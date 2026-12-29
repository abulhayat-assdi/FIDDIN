import Link from 'next/link';
export default function NotFound() { return <div className="grid min-h-dvh place-items-center p-3"><div className="w-full max-w-[420px] rounded-[26px] bg-sheet p-8"><h2>This page does not exist</h2><p className="mt-2 mb-5 text-mute">The link may be old.</p><Link href="/" className="btn btn-primary w-full">Open the books</Link></div></div>; }
