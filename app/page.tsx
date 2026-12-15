import Tracker from './tracker';
export default function Page() {
  if (process.env.NODE_ENV === 'production') return <main className="shell"><h1>Setup incomplete</h1><p>This preview is disabled in production until private authentication and persistence are implemented.</p></main>;
  return <Tracker />;
}
