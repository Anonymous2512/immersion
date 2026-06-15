// Builds and signs bits-wilp-immersion.apk.
//   node build-apk.mjs https://your-site.vercel.app
// Needs JAVA_HOME (JDK 17) and ANDROID_HOME. The first run creates release.keystore: keep it and
// keystore.properties safe, because Android only accepts updates signed with the same key.
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const { JAVA_HOME, ANDROID_HOME } = process.env
if (!JAVA_HOME || !ANDROID_HOME) throw new Error('Set JAVA_HOME and ANDROID_HOME first')
const env = { ...process.env, EXPO_PUBLIC_API_URL: (process.argv[2] ?? '').replace(/\/+$/, ''), NODE_ENV: 'production', CI: '1' }
const run = (file, args, cwd = '.') => execFileSync(file, args, { cwd, env, stdio: 'inherit' })
const windows = process.platform === 'win32'

run(process.execPath, ['node_modules/expo/bin/cli', 'prebuild', '--platform', 'android', '--clean', '--no-install'])
if (windows) run('cmd.exe', ['/c', '.\\gradlew.bat', 'assembleRelease', '--console=plain'], 'android')
else run('./gradlew', ['assembleRelease', '--console=plain'], 'android')

if (!existsSync('release.keystore')) {
  const password = randomBytes(18).toString('hex')
  writeFileSync('keystore.properties', password, { mode: 0o600 })
  run(join(JAVA_HOME, 'bin/keytool'), ['-genkeypair', '-keystore', 'release.keystore', '-alias', 'release', '-keyalg', 'RSA', '-keysize', '3072',
    '-validity', '10000', '-dname', 'CN=Lunch Scanner', '-storepass', password, '-keypass', password])
}
const tools = join(ANDROID_HOME, 'build-tools', readdirSync(join(ANDROID_HOME, 'build-tools')).sort().at(-1))
const signer = ['-jar', join(tools, 'lib/apksigner.jar')]
run(join(JAVA_HOME, 'bin/java'), [...signer, 'sign', '--ks', 'release.keystore', '--ks-pass', 'file:keystore.properties', '--v4-signing-enabled', 'false', '--out', '../bits-wilp-immersion.apk', 'android/app/build/outputs/apk/release/app-release.apk'])
run(join(JAVA_HOME, 'bin/java'), [...signer, 'verify', '--print-certs', '../bits-wilp-immersion.apk'])
console.log(`Built bits-wilp-immersion.apk (${(readFileSync('../bits-wilp-immersion.apk').length / 1048576).toFixed(1)} MB) for ${env.EXPO_PUBLIC_API_URL || 'any server'}`)
