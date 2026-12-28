// Android 앱(android/)이 웹 화면에 넣어 주는 기능. 앱의 AppBridge.kt와 이름을 맞춘다.

export interface AndroidAppStatus {
    connected: boolean
    notificationAccess: boolean
    batteryUnrestricted: boolean
    apps: { id: string; name: string; sms: boolean; enabled: boolean }[]
}

interface AndroidApp {
    status(): string
    connect(token: string): void
    disconnect(): void
    setApp(id: string, enabled: boolean): void
    openNotificationAccess(): void
    openAppInfo(): void
    allowBackground(): void
}

/** 앱에서 열었을 때만 값이 있다 */
export function getAndroidApp(): AndroidApp | undefined {
    return typeof window === 'undefined' ? undefined : (window as { MoneyTogetherApp?: AndroidApp }).MoneyTogetherApp
}

export function getAndroidStatus(): AndroidAppStatus | null {
    const app = getAndroidApp()
    return app ? JSON.parse(app.status()) : null
}
