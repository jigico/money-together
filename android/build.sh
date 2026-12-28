#!/usr/bin/env bash
# APK 빌드 (Git Bash). 설치된 Android Studio와 SDK만 쓴다.
#   android/build.sh          시험용 서명으로 빌드
#   KEYSTORE=경로 android/build.sh   배포용 서명. 비밀번호는 apksigner가 물어본다
# shortcut: 외부 라이브러리를 쓸 수 없다. 필요해지면 Gradle로 바꾼다
set -euo pipefail
cd "$(dirname "$0")"
export MSYS2_ARG_CONV_EXCL="*" # Git Bash가 -cp의 G:/ 경로를 바꾸지 않게 한다

STUDIO=${STUDIO:-G:/Androidstudio}
SDK=${ANDROID_HOME:-G:/androidsdk}
TOOLS=$SDK/build-tools/36.1.0
JAR=$SDK/platforms/android-36/android.jar
KOTLIN=$STUDIO/plugins/Kotlin/kotlinc/lib
JAVA=$STUDIO/jbr/bin
RES=${RES:-res}
VERSION_CODE=1
VERSION_NAME=1.0

rm -rf build && mkdir -p build/gen build/classes build/dex
java() { "$JAVA/java" -Dfile.encoding=UTF-8 "$@"; }
kotlinc() { java -cp "$KOTLIN/kotlin-compiler.jar" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-reflect -jvm-target 11 "$@"; }

echo "1/4 리소스"
"$TOOLS/aapt2" compile --dir "$RES" -o build/res.zip
"$TOOLS/aapt2" link build/res.zip -o build/base.apk -I "$JAR" --manifest "${MANIFEST:-AndroidManifest.xml}" --java build/gen \
    --min-sdk-version 29 --target-sdk-version 36 --version-code $VERSION_CODE --version-name $VERSION_NAME

echo "2/4 테스트"
kotlinc -d build/test.jar src/com/jigico/moneytogether/PaymentText.kt test/PaymentTextTest.kt
java -cp "build/test.jar;$KOTLIN/kotlin-stdlib.jar" com.jigico.moneytogether.PaymentTextTestKt

echo "3/4 컴파일"
R=build/gen/com/jigico/moneytogether/R.java
kotlinc -cp "$JAR" -d build/classes src "$R"
"$JAVA/javac" -encoding UTF-8 --release 11 -d build/classes "$R"
java -cp "$TOOLS/lib/d8.jar" com.android.tools.r8.D8 --release --min-api 29 --lib "$JAR" --output build/dex \
    $(find build/classes -name '*.class') "$KOTLIN/kotlin-stdlib.jar"

echo "4/4 서명"
"$JAVA/jar" uf build/base.apk -C build/dex classes.dex
"$TOOLS/zipalign" -f -P 16 4 build/base.apk build/aligned.apk
if [ -n "${KEYSTORE:-}" ]; then
    SIGN=(--ks "$KEYSTORE")
else
    [ -f debug.keystore ] || "$JAVA/keytool" -genkeypair -keystore debug.keystore -storepass android -keypass android \
        -alias debug -keyalg RSA -validity 10000 -dname CN=debug
    SIGN=(--ks debug.keystore --ks-pass pass:android)
fi
java -jar "$TOOLS/lib/apksigner.jar" sign "${SIGN[@]}" --out build/money-together.apk build/aligned.apk
java -jar "$TOOLS/lib/apksigner.jar" verify --verbose build/money-together.apk | head -4
ls -l build/money-together.apk
