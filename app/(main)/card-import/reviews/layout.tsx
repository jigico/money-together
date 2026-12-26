import type { Metadata } from 'next'

export const metadata: Metadata = {
    title: '확인 필요한 카드 결제 | 머니투게더',
}

export default function Layout({ children }: { children: React.ReactNode }) {
    return <>{children}</>
}
