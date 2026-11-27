# Catalina native debug build

Source: `2b3ef8bf4ce87d67bbc91517670afafd788b05cb`. Intel macOS Catalina 10.15.8, Zulu JDK 17.0.19, Node 22.22.2, Gradle 9.3.1. Set `ANDROID_HOME` and `ANDROID_SDK_ROOT` to the installed SDK for the build. Verified Platform 36 revision 2, Build Tools 36.0.0 and NDK 27.1.12297006. No dependency pins were changed.

From `apps/mobile/android`, `./gradlew --no-daemon --console=plain --max-workers=2 :app:assembleDebug` succeeded in 4m 38s (76 tasks executed, 5 up-to-date).

- Package `com.glowtalkmobile`, version `1.0` (code `1`), compile/target SDK 36.
- ABIs: `arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64`.
- APK ZIP integrity and v2 Android Debug signature verified.
- APK size: 121,024,574 bytes. SHA-256: `d6bdba03c05b0e4482e6d27cf255197526959d5e2d5a44d05066c556066bc92c`.
- Artifact preserved locally, not uploaded. Debug APK has no embedded JS bundle; use Metro for execution. This build did not set a live Micro origin.

ADB showed no connected device. The known incompatible Catalina emulator was not retried. For an authorized physical device, follow [Development](DEVELOPMENT.md) for Metro and the separately configured isolated HTTPS fixture. Device launch, two-instance messaging and native visual measurement remain unverified.
