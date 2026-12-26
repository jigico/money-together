import { Skeleton } from "@/components/ui/skeleton"

// 내역 입력·수정 화면이 같은 폼 구조라 함께 쓴다.
export function EntryFormSkeleton({ title }: { title: string }) {
    return (
        <div role="status" aria-label="불러오는 중" className="min-h-screen bg-[#F5F5F7] flex flex-col max-w-md mx-auto">
            <div className="flex items-center justify-between px-4 pt-2 pb-2">
                <Skeleton className="w-10 h-10 rounded-full" />
                <h1 className="text-lg font-semibold text-gray-900">{title}</h1>
                <Skeleton className="w-10 h-10 rounded-full" />
            </div>

            {/* 유형 탭 */}
            <div className="px-6 pb-3">
                <div className="grid grid-cols-4 gap-1 bg-white rounded-2xl p-1 shadow-sm">
                    {[0, 1, 2, 3].map((i) => (
                        <Skeleton key={i} className="h-9 rounded-xl bg-gray-100" />
                    ))}
                </div>
            </div>

            {/* 금액 */}
            <div className="py-4">
                <Skeleton className="h-12 w-32 mx-auto rounded-xl" />
            </div>

            {/* 멤버 */}
            <div className="px-6 pb-4">
                <div className="bg-white rounded-2xl p-1.5 shadow-sm flex gap-1">
                    <Skeleton className="h-11 flex-1 rounded-xl bg-gray-100" />
                    <Skeleton className="h-11 flex-1 rounded-xl bg-gray-100" />
                </div>
            </div>

            {/* 날짜·카테고리, 지출처·메모 */}
            <div className="px-6 pb-4 space-y-3">
                {[0, 1].map((i) => (
                    <div key={i} className="bg-white rounded-2xl py-2 px-4 shadow-sm flex items-center gap-3">
                        <Skeleton className="w-10 h-10 rounded-xl" />
                        <Skeleton className="h-5 w-32" />
                    </div>
                ))}
                {[0, 1].map((i) => (
                    <div key={i} className="bg-white rounded-2xl h-[72px] px-4 pt-4 shadow-sm">
                        <Skeleton className="h-3 w-12 mb-3" />
                        <Skeleton className="h-4 w-48" />
                    </div>
                ))}
                <Skeleton className="h-5 w-44 mx-1" />
            </div>

            {/* 저장 버튼 */}
            <div className="mt-auto bg-white rounded-t-[2rem] shadow-[0_-4px_30px_rgba(0,0,0,0.05)] p-4 pb-28">
                <Skeleton className="h-[60px] rounded-2xl" />
            </div>
        </div>
    )
}
