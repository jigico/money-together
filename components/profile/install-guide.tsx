import { ChevronDown, Smartphone } from "lucide-react"
import { Card } from "@/components/ui/card"

/** 홈 화면 설치 안내. 이미 홈 화면 앱으로 열었으면 숨긴다. */
export function InstallGuide() {
    return (
        <Card className="bg-white rounded-2xl shadow-sm border-0 overflow-hidden [@media(display-mode:standalone)]:hidden">
            <details className="group">
                <summary className="px-5 py-4 flex items-center justify-between cursor-pointer list-none [&::-webkit-details-marker]:hidden active:bg-gray-50 transition-colors">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-blue-100 flex items-center justify-center">
                            <Smartphone className="w-5 h-5 text-blue-600" />
                        </div>
                        <span className="text-[15px] font-medium text-gray-900">홈 화면에 앱으로 추가</span>
                    </div>
                    <ChevronDown className="w-5 h-5 text-gray-400 transition-transform group-open:rotate-180" />
                </summary>
                <dl className="px-5 pb-5 space-y-3 text-sm text-gray-600">
                    <div>
                        <dt className="font-semibold text-gray-900">아이폰 (Safari)</dt>
                        <dd>공유 버튼을 누르고 &lsquo;홈 화면에 추가&rsquo;를 선택하세요. 처음 열 때 다시 로그인해야 할 수 있어요.</dd>
                    </div>
                    <div>
                        <dt className="font-semibold text-gray-900">안드로이드 (Chrome)</dt>
                        <dd>오른쪽 위 메뉴(⋮)에서 &lsquo;홈 화면에 추가&rsquo; 또는 &lsquo;앱 설치&rsquo;를 선택하세요.</dd>
                    </div>
                </dl>
            </details>
        </Card>
    )
}
