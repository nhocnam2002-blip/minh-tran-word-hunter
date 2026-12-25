'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../public/reading-voice.js'),'utf8');

function fixture({rejectPriority=false}={}){
  const peers=[],tracks=[],constraints=[],calls=[];
  const status={textContent:''},output={paused:true,muted:false,
    play(){this.paused=false;return Promise.resolve();},pause(){this.paused=true;}};
  const codecs=[{mimeType:'audio/PCMU'},{mimeType:'audio/opus',clockRate:48000},{mimeType:'audio/telephone-event'}];
  class PC{
    constructor(config){
      this.config=config;this.iceGatheringState='complete';this.signalingState='stable';this.connectionState='new';
      const sender={track:null,updates:[],async replaceTrack(track){this.track=track;},getParameters(){return {encodings:[{}]};},
        async setParameters(p){if(rejectPriority&&p.encodings[0].networkPriority)throw Error('unsupported priority');this.updates.push(p.encodings[0]);}};
      this.transceiver={sender,receiver:{track:{kind:'audio'}},setCodecPreferences(list){this.codecs=list;}};
      peers.push(this);
    }
    addTransceiver(track){this.transceiver.sender.track=track;return this.transceiver;}
    getTransceivers(){return [this.transceiver];}
    async createOffer(){return {type:'offer',sdp:'v=0\r\n'};}
    async createAnswer(){return {type:'answer',sdp:'v=0\r\n'};}
    async setLocalDescription(d){this.localDescription=d;}
    async setRemoteDescription(d){this.remoteDescription=d;}
    close(){this.signalingState='closed';}
  }
  const window={RTCPeerConnection:PC,RTCRtpReceiver:{getCapabilities:()=>({codecs})}};
  const navigator={mediaDevices:{async getUserMedia(options){constraints.push(options);const track={stopped:false,stop(){this.stopped=true;}};tracks.push(track);return {getTracks:()=>[track],getAudioTracks:()=>[track]};}}};
  const root={querySelector:s=>s==='[data-reading-voice-status]'?status:null};
  const document={createElement:()=>output};
  const call=async(action,body)=>{calls.push({action,body});if(action==='readingVoiceConfig')return {iceServers:[{urls:'stun:example.invalid'}]};if(action==='readingVoiceStart')return {sessionId:'s'};if(action==='readingVoiceHost')return {answer:'v=0\r\n',allowed:false,requested:false};return {};};
  vm.runInNewContext(source,{window,navigator,document,RTCPeerConnection:PC,setTimeout,clearTimeout});
  return {voice:window.WhReadingVoice.create({call,root}),peers,tracks,constraints,calls,output,status};
}
test('teacher prefers Opus with fallback, processes mono speech, and keeps incoming student muted until approved',async()=>{
  const f=fixture();
  await f.voice.toggleTeacher('a');
  const p=f.peers[0],a=f.constraints[0].audio;
  assert.equal(a.echoCancellation,true);assert.equal(a.noiseSuppression,true);assert.equal(a.autoGainControl,true);
  assert.equal(a.sampleRate.ideal,48000);assert.equal(a.channelCount.ideal,1);assert.equal(f.tracks[0].contentHint,'speech');
  assert.equal(p.transceiver.codecs[0].mimeType,'audio/opus');assert.equal(p.transceiver.codecs.length,3);
  assert.equal(p.transceiver.sender.updates.at(-1).maxBitrate,64000);
  assert.equal(p.config.iceServers[0].urls,'stun:example.invalid');
  await f.voice.pollHost();
  p.ontrack({streams:[{}],track:{}});
  assert.equal(f.output.muted,true);
  p.connectionState='disconnected';p.onconnectionstatechange();assert.match(f.status.textContent,/interrupted/);
  f.voice.stop();assert.equal(f.tracks[0].stopped,true);assert.equal(p.signalingState,'closed');
});
test('student requires teacher permission, uses the same speech processing, and falls back when priority unsupported',async()=>{
  const f=fixture({rejectPriority:true});
  const offer={sessionId:'s',offer:'v=0\r\n',requested:false,allowed:false};
  await f.voice.receive('a',offer);
  await f.voice.requestStudent();assert.equal(f.tracks.length,0);assert.ok(f.calls.some(c=>c.action==='readingVoiceRequest'));
  await f.voice.receive('a',{...offer,allowed:true});
  await f.voice.requestStudent();assert.equal(f.tracks.length,1);
  const params=f.peers[0].transceiver.sender.updates.at(-1);
  assert.equal(params.maxBitrate,64000);assert.equal(params.networkPriority,undefined);
  assert.equal(f.tracks[0].contentHint,'speech');
  await f.voice.receive('a',{...offer,allowed:false});
  assert.equal(f.tracks[0].stopped,true);assert.equal(f.peers[0].transceiver.sender.track,null);
  f.voice.stop();
});
