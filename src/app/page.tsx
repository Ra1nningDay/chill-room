import { getRooms, getAgents, getRoomChatHistory } from '@/app/actions';
import HomeClient from '@/components/HomeClient';

export default async function Home() {
  const rooms = await getRooms();
  const agents = await getAgents();
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.OPENAI_API_KEY;

  // Get initial room and its history
  const initialRoomId = rooms[0]?.id || '';
  const initialMessages = initialRoomId ? await getRoomChatHistory(initialRoomId) : [];

  return (
    <main className="min-h-screen bg-gray-100">
      {!apiKey && (
        <div className="bg-orange-100 text-orange-800 p-4 text-center font-bold">
          ⚠️ Warning: No API Key found. The AI will not respond. Please set GOOGLE_GENERATIVE_AI_API_KEY in .env
        </div>
      )}
      <HomeClient
        initialRooms={rooms}
        initialAgents={agents}
        initialRoomId={initialRoomId}
        initialMessages={initialMessages}
      />
    </main>
  );
}
