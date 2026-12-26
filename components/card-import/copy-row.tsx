"use client"

import { useState } from "react"
import { Check, Copy } from "lucide-react"

/** 값과 복사 버튼을 한 줄로 보여준다 */
export function CopyRow({ label, value }: { label: string; value: string }) {
    const [copied, setCopied] = useState(false)
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(value)
            setCopied(true)
            setTimeout(() => setCopied(false), 2000)
        } catch {
            alert('복사하지 못했습니다. 길게 눌러 직접 복사해 주세요.')
        }
    }
    return (
        <div className="flex items-center gap-3 rounded-xl bg-gray-50 px-4 py-3">
            <div className="min-w-0 flex-1">
                <p className="text-xs text-gray-500">{label}</p>
                <p className="break-all text-sm font-medium text-gray-900">{value}</p>
            </div>
            <button
                type="button"
                onClick={copy}
                aria-label={`${label} 복사`}
                className="w-10 h-10 flex-shrink-0 rounded-xl bg-white shadow-sm flex items-center justify-center active:scale-95 transition-transform"
            >
                {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4 text-gray-600" />}
            </button>
        </div>
    )
}
