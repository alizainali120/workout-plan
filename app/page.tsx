import Tracker from './tracker';
import CloudGate from './cloud-gate';
export default function Page() { return process.env.NEXT_PUBLIC_CLOUD_ENABLED === 'true' ? <CloudGate /> : <Tracker />; }
