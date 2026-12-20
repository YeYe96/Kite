import {createClip,spring} from '../../src/index.js'

// Two anticipatory glances and a settling beat. Pre-sample the wind
// response so seeking to any frame produces the same pose as playback.
const duration=8
const sample=createClip({duration,tracks:{
  yaw:[[0,0],[.6,0],[1.74,18],[2.64,16],[3.8,3],[4.62,-17],[5.77,-18],[7.1,0],[8,0]],
  pitch:[[0,0],[.64,-4],[1.48,5],[1.79,.6],[2.42,4],[3.1,2],[3.82,-6],[4.78,5.7],[5.4,2.6],[6.48,-5.7],[7.15,2],[7.75,0]],
  smile:[[0,0],[.57,-.25],[1.38,.18],[1.86,.91],[2.53,.6],[3.48,-.34],[4.87,-.72],[5.49,-.18],[6.2,.55],[6.72,1],[7.8,0]],
  roll:[[0,0],[1,-2],[2,3.5],[3.45,1],[4.4,-4],[6,-2],[7.44,0]],
  blink:[[0,0],[.47,0],[.55,1],[.69,0],[1.61,0],[1.705,1],[1.76,1],[1.93,0],[3.68,0],[3.77,1],[3.91,0],[6.47,0],[6.55,1],[6.72,0]],
  look:[[0,0],[.29,0],[.54,.9],[1.38,.24],[3.1,.2],[3.43,-.84],[4.7,-.13],[6.1,-.2],[6.36,.55],[7.09,0]],
  breath:[[0,0],[1,.75],[3,-.4],[5,.78],[7,-.4],[8,0]]
}})
const follow=spring(1.9,.52)
const frames=duration*60
const wind=[]
for(let i=-frames;i<=frames;i++){
  const t=i/60
  const target=(sample(t-.02).yaw-sample(t).yaw)*.95+.32*Math.sin(t*Math.PI)
  const v=follow(target,1/60) * Math.sin(Math.PI*t/duration)**2
  if(i>=0)wind.push(v)
}
export function poseAt(t) {
  const {look,...pose}=sample(t)
  return {...pose,body:sample(t-.15).yaw/20,gaze:[look,-pose.pitch*.046],wind:wind[Math.round(((t%duration)+duration)%duration*60)]}
}
