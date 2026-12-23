// Accept the code itself or our labelled invitation. Never put the token in a URL.
export function inviteCode(raw: string) {
  const text = raw.trim()
  const value = text.match(/^초대 코드[：:][ \t]*(.+)$/m)?.[1] ?? text
  const code = value.replace(/[\s-]/g, '').toUpperCase()
  return /^[0-9A-F]{18}$/.test(code) ? code : ''
}

export function inviteMessage(code: string) {
  return [
    '둘이서 떠나요 💌',
    '같은 앱에서 ‘둘이 쓰기’를 열고 아래 코드를 붙여 넣어 줘.',
    '초대 코드: ' + code,
  ].join('\n')
}
