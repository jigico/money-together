import type { Metadata } from 'next'

export const metadata: Metadata = {
    title: '카드 결제 자동 등록 | 머니투게더',
}

export default function Layout({ children }: { children: React.ReactNode }) {
    return <>{children}</>
}
