import { createHash, randomBytes } from 'node:crypto'

const name = process.argv[2]?.trim().toLowerCase()
if (!name || !/^[a-z0-9_]{4,24}$/.test(name)) throw Error('가입할 아이디 하나를 입력하세요.')
const key = randomBytes(24).toString('base64url')
const hash = createHash('sha256').update(name + ':' + key).digest('hex')
console.log('서버 설정에 추가할 해시', hash)
console.log('해당 사용자에게만 전달할 초대키', key)
