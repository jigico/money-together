package com.jigico.moneytogether

private fun expect(expected: Any?, actual: Any?, label: String) =
    check(expected == actual) { "$label: 기대 $expected, 실제 $actual" }

fun main() {
    listOf(
        "신한카드(1234)승인 홍*동 12,300원(일시불)12/26 18:18 가상병원 누적1,449,675원",
        "신한카드(1234)취소 홍*동 12,300원(일시불)12/26 18:18 가상병원",
        "[삼성카드]1234\n자동결제 12/21접수\n가상통신료\n12,300원",
        "KB국민카드1234\n홍*동님\n12/26 14:30\n12,300원\n가상병원\n누적 975,128원",
        "[KB]12/26 09:00\n홍길동\n체크카드출금\n12,300",
        "신한(1234)해외승인 홍*동 20.88 달러 (LU)12/26 00:05 GASANG",
    ).forEach { expect(true, looksLikePayment(it), it) }

    listOf(
        "인증번호 123456, 12,300원 결제 요청", "[가상] 인증 번호 [123456] 12,300원 승인", "오늘 저녁 뭐 먹을까?",
        "내일 3시에 결제하러 가자", "회원 50명이 모였어요", "",
    ).forEach { expect(false, looksLikePayment(it), it) }
    println("테스트 통과")
}
