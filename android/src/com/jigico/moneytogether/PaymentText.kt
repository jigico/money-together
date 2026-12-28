package com.jigico.moneytogether

private val AMOUNT = Regex("""\d\s*(?:원|달러|엔|유로|위안)|₩\s*\d|US\$|USD|JPY|EUR|체크카드출금""")
private val PAYMENT = Regex("승인|취소|결제|사용|일시불|누적|체크카드출금")
private val SECRET = Regex("인증\\s*번호|인증\\s*코드|비밀\\s*번호|OTP", RegexOption.IGNORE_CASE)

/** 결제로 보이는 내용만 휴대폰 밖으로 보낸다. 자세한 판단은 서버가 한다 */
fun looksLikePayment(text: String) =
    AMOUNT.containsMatchIn(text) && PAYMENT.containsMatchIn(text) && !SECRET.containsMatchIn(text)
