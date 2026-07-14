"use client";

import { useEffect, useRef } from "react";
import { useAgentChat } from "../../hooks/useAgentChat";
import { useThreadPresence } from "../../hooks/useThreadPresence";
import { useChat } from "../../contexts/ChatContext";
import { ChatMessage } from "../ChatMessage";
import { ConfirmationCard } from "../ConfirmationCard";
import { ImageUploadInput } from "../ImageUploadInput";
import { WelcomeView } from "../WelcomeView";
import type { Message } from "@/app/actions/chat";

interface SeraChatProps {
  chatID: string | null;
  initialMessages: Message[];
  initialModel?: string;
  initialAgentID?: string;
}

export function SeraChat({
  chatID,
  initialMessages,
  initialModel,
  initialAgentID,
}: SeraChatProps) {
  const { refreshChats, markRead } = useChat();
  const {
    messages,
    sendMessage,
    isLoading,
    chatID: activeChatID,
    stopGeneration,
    queue,
    dismissFromQueue,
    pendingConfirmations,
    resolveConfirmation,
    model,
    setModel,
    agentID,
    setAgentID,
  } = useAgentChat({
    initialMessages,
    chatID,
    initialModel,
    initialAgentID,
  });

  const scrollRef = useRef<HTMLDivElement>(null);
  const hasNavigatedRef = useRef(false);

  // Report presence while this thread is open + actively viewed, and clear its
  // unread badge on open (covers deep links from ntfy notifications).
  useThreadPresence(activeChatID);
  useEffect(() => {
    if (activeChatID) markRead(activeChatID);
  }, [activeChatID, markRead]);

  // Update URL + refresh sidebar after streaming completes
  const prevLoadingRef = useRef(false);
  useEffect(() => {
    if (prevLoadingRef.current && !isLoading) {
      if (!chatID && activeChatID && !hasNavigatedRef.current) {
        hasNavigatedRef.current = true;
        window.history.replaceState(null, "", `/chat/${activeChatID}`);
      }
      refreshChats();
    }
    prevLoadingRef.current = isLoading;
  }, [isLoading, chatID, activeChatID, refreshChats]);

  // Auto-scroll
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading, pendingConfirmations]);

  // Welcome view on /new with no messages
  if (chatID === null && messages.length === 0) {
    return (
      <div className="flex h-full w-full flex-col bg-background">
        <WelcomeView
          onSend={sendMessage}
          selectedModel={model}
          onModelChange={setModel}
          selectedAgentID={agentID}
          onAgentChange={setAgentID}
        />
      </div>
    );
  }

  const showPendingIndicator =
    isLoading &&
    messages.length > 0 &&
    messages[messages.length - 1].role === "user";

  const lastAssistantIndex = messages.findLastIndex(
    (m) => m.role === "assistant",
  );

  return (
    <div className="flex h-full w-full flex-col bg-background relative">
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 pb-4">
        <div className="flex flex-col min-h-full justify-start pt-4">
          {messages.map((message, index) => (
            <ChatMessage
              key={message.id}
              message={message}
              isLoading={index === messages.length - 1 && isLoading}
              isLatestAssistant={index === lastAssistantIndex}
            />
          ))}

          {pendingConfirmations.map((c) => (
            <ConfirmationCard
              key={c.confirmationID}
              confirmation={c}
              onResolve={resolveConfirmation}
            />
          ))}

          {showPendingIndicator && (
            <ChatMessage
              message={{
                id: "temp-thinking",
                role: "assistant",
                content: "",
              }}
              isLoading={true}
            />
          )}
        </div>
      </div>

      <div className="w-full max-w-[672px] mx-auto">
        <ImageUploadInput
          inProgress={isLoading}
          onSend={sendMessage}
          onStop={stopGeneration}
          queue={queue}
          onDismissFromQueue={dismissFromQueue}
          selectedModel={model}
          onModelChange={setModel}
          selectedAgentID={agentID}
          onAgentChange={setAgentID}
        />
      </div>
    </div>
  );
}
