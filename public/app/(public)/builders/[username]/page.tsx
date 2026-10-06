//pages/builder/[username]/page.tsx

import { BuilderPage } from "@/components/public/public-pages";
export default async function Page({ params }: { params: Promise<{ username: string }> }) { const { username } = await params; return <BuilderPage username={username} /> }
