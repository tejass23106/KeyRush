export interface ChatMessage {
  id: string;        // server-generated UUID
  roomCode: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number; // Unix ms
}
