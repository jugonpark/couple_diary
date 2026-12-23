import {guestSource} from './account'
import {key, initial, wallet, destinations, type Game} from './game'
import {defaultProfiles,species, type Profiles, type Entry} from './pair'
import {cleanCast,cleanProgress,collectionOf} from './accountProgress'
import {readDiary} from './garden/flowers'
import {readHome} from './home/home'
import {grow} from './growth'
import {sanitizeCampDinnerState} from './cooking/campDinner'
import {CAMP_DINNER_STORAGE_KEY} from './cooking/campDinnerSync'

// Local computation only. Neither the book, photos nor the game object go into the request.
export function guestProgress(castKey:string) {
  const prefix=guestSource()
  if(prefix===null) return null
  const read=(name:string)=>localStorage.getItem(prefix+name)
  const raw=read(castKey)
  const ids=raw?JSON.parse(raw):defaultProfiles()
  const cast:Profiles=Array.isArray(ids)&&ids.length===2&&ids.every(s=>species.includes(s))
    ?defaultProfiles(ids[0],ids[1]):cleanCast(ids)
  const game:Game={...initial(Date.now()),...JSON.parse(read(key)??'{}')}
  const book=readDiary(read('our-trip-notes'))
  const dinner=read(CAMP_DINNER_STORAGE_KEY)
  const dishes=dinner?sanitizeCampDinnerState(JSON.parse(dinner)).dishes:[]
  const points={...game.growthPoints}
  // Match the growth contribution of useSnapshots without reading photo bytes or tasks into entries.
  const snapshots=game.photos.map(({id,day,stage,reason}):Entry=>({
    id:'snap'+id,day,kind:'사진',author:0,time:'',text:destinations[stage]+' · '+reason
  }))
  const entries=[...book.entries,...snapshots]
  cast.forEach((profile,i)=>{
    const id=i+'-'+profile.species
    const score=grow(profile,entries,game.day,0,dishes).points
    if(score) points[id]=Math.max(points[id]??0,score)
  })
  const value=cleanProgress({cast,xp:game.travelXp??wallet(game).earned,points,friends:game.friends,
    ...collectionOf(readHome(book.house),book.life)})
  if(!raw&&!value.xp&&!Object.keys(points).length&&!Object.keys(value.friends).length&&
    !Object.keys(value.marks).length&&!Object.keys(value.rare).length&&!value.seen.some(Boolean)&&!value.unlocked.length) return null
  return {prefix,value,hasCast:!!raw}
}
