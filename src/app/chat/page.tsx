import type { Metadata } from "next";
import { ChatApp } from "@/components/chat/ChatApp";

export const metadata: Metadata = {
  title: "Sabrina AI Dashboard",
  description: "Ask Sabrina about secondary markets for private capital funds.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/chat" },
};

export default function ChatPage() {
  return <ChatApp />;
}
