import { useState, useEffect, useRef } from 'react';
import { MessageCircle, Send, X, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { useActiveChats, useChatHistory, useSendMessage, useGetUserProfile } from '@/hooks/useQueries';
import { useInternetIdentity } from '@/hooks/useInternetIdentity';
import { Principal } from '@icp-sdk/core/principal';
import { toast } from 'sonner';
import type { Conversation } from '@/backend';

interface ChatPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ChatPanel({ isOpen, onClose }: ChatPanelProps) {
  const [selectedChat, setSelectedChat] = useState<Principal | null>(null);
  const [messageInput, setMessageInput] = useState('');
  const [newChatPrincipal, setNewChatPrincipal] = useState('');
  const [showNewChat, setShowNewChat] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const { identity } = useInternetIdentity();
  const { data: activeChats = [], isLoading: chatsLoading } = useActiveChats();
  const { data: messages = [] } = useChatHistory(selectedChat);
  const sendMessageMutation = useSendMessage();

  const currentPrincipal = identity?.getPrincipal();

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async () => {
    if (!messageInput.trim() || !selectedChat) return;

    try {
      await sendMessageMutation.mutateAsync({
        receiver: selectedChat,
        content: messageInput.trim(),
      });
      setMessageInput('');
    } catch (error) {
      toast.error('Failed to send message', {
        description: error instanceof Error ? error.message : 'Please try again',
      });
    }
  };

  const handleStartNewChat = () => {
    try {
      const principal = Principal.fromText(newChatPrincipal.trim());
      setSelectedChat(principal);
      setShowNewChat(false);
      setNewChatPrincipal('');
    } catch (error) {
      toast.error('Invalid Principal ID', {
        description: 'Please enter a valid Principal ID',
      });
    }
  };

  const getOtherParticipant = (conversation: Conversation): Principal => {
    return conversation.participants.find(
      (p) => p.toString() !== currentPrincipal?.toString()
    ) || conversation.participants[0];
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-96 bg-background border-l shadow-lg">
      <Card className="h-full rounded-none border-0">
        <CardHeader className="border-b">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageCircle className="h-5 w-5 text-primary" />
              <CardTitle>Messages</CardTitle>
            </div>
            <Button variant="ghost" size="icon" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>
          <CardDescription>Chat with other wallet users</CardDescription>
        </CardHeader>

        <div className="flex h-[calc(100vh-10rem)]">
          {/* Chat List */}
          <div className="w-full border-r">
            <div className="p-3 border-b">
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => setShowNewChat(!showNewChat)}
              >
                <MessageCircle className="mr-2 h-4 w-4" />
                New Chat
              </Button>
            </div>

            {showNewChat && (
              <div className="p-3 border-b space-y-2">
                <Input
                  placeholder="Enter Principal ID"
                  value={newChatPrincipal}
                  onChange={(e) => setNewChatPrincipal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleStartNewChat();
                  }}
                />
                <Button size="sm" className="w-full" onClick={handleStartNewChat}>
                  Start Chat
                </Button>
              </div>
            )}

            <ScrollArea className="h-[calc(100vh-16rem)]">
              {chatsLoading ? (
                <div className="p-4 text-center text-sm text-muted-foreground">
                  Loading chats...
                </div>
              ) : activeChats.length === 0 ? (
                <div className="p-4 text-center text-sm text-muted-foreground">
                  No conversations yet. Start a new chat!
                </div>
              ) : (
                <div className="space-y-1 p-2">
                  {activeChats.map((chat) => {
                    const otherParticipant = getOtherParticipant(chat);
                    const isSelected = selectedChat?.toString() === otherParticipant.toString();
                    const lastMessage = chat.messages[chat.messages.length - 1];

                    return (
                      <ChatListItem
                        key={otherParticipant.toString()}
                        principal={otherParticipant}
                        lastMessage={lastMessage?.content}
                        timestamp={lastMessage?.timestamp}
                        isSelected={isSelected}
                        onClick={() => setSelectedChat(otherParticipant)}
                      />
                    );
                  })}
                </div>
              )}
            </ScrollArea>
          </div>

          {/* Chat Messages */}
          {selectedChat ? (
            <div className="flex-1 flex flex-col">
              <div className="p-3 border-b">
                <ChatHeader principal={selectedChat} />
              </div>

              <ScrollArea className="flex-1 p-4">
                <div className="space-y-4">
                  {messages.length === 0 ? (
                    <div className="text-center text-sm text-muted-foreground py-8">
                      No messages yet. Start the conversation!
                    </div>
                  ) : (
                    messages.map((msg, idx) => {
                      const isOwn = msg.sender.toString() === currentPrincipal?.toString();
                      return (
                        <div
                          key={idx}
                          className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[80%] rounded-lg px-3 py-2 ${
                              isOwn
                                ? 'bg-primary text-primary-foreground'
                                : 'bg-muted'
                            }`}
                          >
                            <p className="text-sm">{msg.content}</p>
                            <p className="text-xs opacity-70 mt-1">
                              {new Date(Number(msg.timestamp) / 1000000).toLocaleTimeString()}
                            </p>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>
              </ScrollArea>

              <div className="p-3 border-t">
                <div className="flex gap-2">
                  <Input
                    placeholder="Type a message..."
                    value={messageInput}
                    onChange={(e) => setMessageInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    disabled={sendMessageMutation.isPending}
                  />
                  <Button
                    size="icon"
                    onClick={handleSendMessage}
                    disabled={!messageInput.trim() || sendMessageMutation.isPending}
                  >
                    <Send className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-muted-foreground">
              <div className="text-center">
                <MessageCircle className="h-12 w-12 mx-auto mb-2 opacity-50" />
                <p className="text-sm">Select a chat to start messaging</p>
              </div>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

function ChatListItem({
  principal,
  lastMessage,
  timestamp,
  isSelected,
  onClick,
}: {
  principal: Principal;
  lastMessage?: string;
  timestamp?: bigint;
  isSelected: boolean;
  onClick: () => void;
}) {
  const { data: profile } = useGetUserProfile(principal);

  return (
    <button
      onClick={onClick}
      className={`w-full p-3 rounded-lg text-left transition-colors ${
        isSelected ? 'bg-accent' : 'hover:bg-accent/50'
      }`}
    >
      <div className="flex items-center gap-3">
        <Avatar className="h-10 w-10">
          <AvatarImage src={profile?.avatarUrl} />
          <AvatarFallback>
            <User className="h-5 w-5" />
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <p className="font-medium text-sm truncate">
            {profile?.name || principal.toString().slice(0, 10) + '...'}
          </p>
          {lastMessage && (
            <p className="text-xs text-muted-foreground truncate">{lastMessage}</p>
          )}
        </div>
        {timestamp && (
          <span className="text-xs text-muted-foreground">
            {new Date(Number(timestamp) / 1000000).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        )}
      </div>
    </button>
  );
}

function ChatHeader({ principal }: { principal: Principal }) {
  const { data: profile } = useGetUserProfile(principal);

  return (
    <div className="flex items-center gap-3">
      <Avatar className="h-10 w-10">
        <AvatarImage src={profile?.avatarUrl} />
        <AvatarFallback>
          <User className="h-5 w-5" />
        </AvatarFallback>
      </Avatar>
      <div className="flex-1 min-w-0">
        <p className="font-medium text-sm">
          {profile?.name || 'Unknown User'}
        </p>
        <p className="text-xs text-muted-foreground truncate">
          {principal.toString()}
        </p>
      </div>
    </div>
  );
}

