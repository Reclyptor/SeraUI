"use client";

import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { getChats, type ChatListItem } from "@/app/actions/chat";
import { useUser } from "@/app/hooks/useUser";

const EVENTS_URL = "/api/v1/agent/events";

interface ChatUpdatedEvent {
  type: "chat.updated";
  chatID: string;
  agentID?: string;
  preview: string;
  origin: string;
  timestamp: number;
}

interface ChatContextValue {
  recentChats: ChatListItem[];
  isLoading: boolean;
  error: string | null;
  refreshChats: () => Promise<void>;
  sessionId: string;
  startNewChat: () => void;
  unreadChatIDs: Set<string>;
  markRead: (chatID: string) => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

function addTo(set: Set<string>, id: string): Set<string> {
  if (set.has(id)) return set;
  const next = new Set(set);
  next.add(id);
  return next;
}

function removeFrom(set: Set<string>, id: string): Set<string> {
  if (!set.has(id)) return set;
  const next = new Set(set);
  next.delete(id);
  return next;
}

export function ChatProvider({ children }: { children: ReactNode }) {
  const [recentChats, setRecentChats] = useState<ChatListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState(() => crypto.randomUUID());

  // Live unread state layered over the server-provided `unread` flags:
  // `liveUnread` collects chats that received a message this session, and
  // `readChatIDs` suppresses chats the user has since opened (covering the
  // window where the server read-state hasn't propagated back into a refetch).
  const [liveUnread, setLiveUnread] = useState<Set<string>>(new Set());
  const [readChatIDs, setReadChatIDs] = useState<Set<string>>(new Set());

  const { isAuthenticated } = useUser();

  const refreshChats = useCallback(async () => {
    try {
      const chats = await getChats();
      setRecentChats(chats);
      setError(null);
    } catch (err) {
      console.error("Failed to fetch chats:", err);
      setError("Failed to load chats");
    }
  }, []);

  const startNewChat = useCallback(() => {
    setSessionId(crypto.randomUUID());
  }, []);

  const markRead = useCallback((chatID: string) => {
    setReadChatIDs((prev) => addTo(prev, chatID));
    setLiveUnread((prev) => removeFrom(prev, chatID));
  }, []);

  const unreadChatIDs = useMemo(() => {
    const ids = new Set<string>();
    for (const chat of recentChats) {
      if (chat.unread) ids.add(chat._id);
    }
    for (const id of liveUnread) ids.add(id);
    for (const id of readChatIDs) ids.delete(id);
    return ids;
  }, [recentChats, liveUnread, readChatIDs]);

  useEffect(() => {
    let cancelled = false;
    // setIsLoading fires only after the async fetch resolves, so the
    // rule's cascading-render concern doesn't apply. This is the
    // canonical "load data on mount, flip loading off when done" shape.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refreshChats().finally(() => {
      if (!cancelled) setIsLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [refreshChats]);

  // Mirror the currently-viewed chat ID and the set of known chat IDs into
  // refs so the long-lived EventSource handler reads fresh values without
  // re-subscribing on every navigation or list refresh.
  const pathname = usePathname();
  const currentChatIDRef = useRef<string | null>(null);
  useEffect(() => {
    currentChatIDRef.current = pathname.match(/^\/chat\/(.+)/)?.[1] ?? null;
  }, [pathname]);

  const knownChatIDsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    knownChatIDsRef.current = new Set(recentChats.map((c) => c._id));
  }, [recentChats]);

  // Single always-on per-user stream announcing that a message landed in some
  // thread (even one that isn't open). Separate from the per-run streaming in
  // useAgentChat — a tiny inline handler, no reducer. EventSource auto-resumes
  // via Last-Event-ID and heartbeat comments never fire `onmessage`.
  useEffect(() => {
    if (!isAuthenticated) return;

    const es = new EventSource(EVENTS_URL);

    es.onmessage = (e) => {
      let event: ChatUpdatedEvent;
      try {
        event = JSON.parse(e.data);
      } catch {
        return;
      }
      if (event.type !== "chat.updated" || typeof event.chatID !== "string") {
        return;
      }

      const { chatID } = event;
      if (chatID === currentChatIDRef.current) return;

      setLiveUnread((prev) => addTo(prev, chatID));
      setReadChatIDs((prev) => removeFrom(prev, chatID));

      if (!knownChatIDsRef.current.has(chatID)) {
        refreshChats();
      }
    };

    return () => {
      es.close();
    };
  }, [isAuthenticated, refreshChats]);

  return (
    <ChatContext.Provider
      value={{
        recentChats,
        isLoading,
        error,
        refreshChats,
        sessionId,
        startNewChat,
        unreadChatIDs,
        markRead,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChat() {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error("useChat must be used within a ChatProvider");
  }
  return context;
}
