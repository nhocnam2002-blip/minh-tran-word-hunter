'use strict';
window.WhReadingVoice=(()=>{
  function iceReady(pc){
    if(pc.iceGatheringState==='complete')return Promise.resolve();
    return new Promise(resolve=>{
      const finish=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',change);resolve();};
      const change=()=>{if(pc.iceGatheringState==='complete'||pc.signalingState==='closed')finish();};
      const timer=setTimeout(finish,8000);
      pc.addEventListener('icegatheringstatechange',change);
    });
  }
  // Browser-native WebRTC speech processing. Opus offers wideband speech and adapts to
  // available bandwidth; preserve every supported fallback codec for older clients.
  function preferSpeech(transceiver){
    if(!transceiver?.setCodecPreferences)return;
    try{
      const codecs=window.RTCRtpReceiver?.getCapabilities?.('audio')?.codecs||[];
      const opus=codecs.filter(c=>c.mimeType.toLowerCase()==='audio/opus');
      if(opus.length)transceiver.setCodecPreferences([...opus,...codecs.filter(c=>!opus.includes(c))]);
    }catch{} // Safari/older clients use their negotiated defaults.
  }
  async function tuneSender(sender){
    if(!sender?.getParameters||!sender?.setParameters)return;
    const apply=async highPriority=>{
      const params=sender.getParameters();
      if(!params.encodings?.length)return;
      for(const encoding of params.encodings){
        // A ceiling, not a fixed rate. Congestion control can reduce it on poor Wi-Fi.
        encoding.maxBitrate=64000;
        if(highPriority){encoding.priority='high';encoding.networkPriority='high';}
      }
      await sender.setParameters(params);
    };
    try{await apply(true);}catch{try{await apply(false);}catch{}}
  }
  function create({call,root}){
    let active=null,generation=0,busy=false;
    const output=document.createElement('audio');
    output.autoplay=true;
    output.playsInline=true;
    const capture=async()=>{
      const stream=await navigator.mediaDevices.getUserMedia({audio:{
        echoCancellation:true,noiseSuppression:true,autoGainControl:true,
        channelCount:{ideal:1},sampleRate:{ideal:48000}
      },video:false});
      for(const track of stream.getAudioTracks())try{track.contentHint='speech';}catch{}
      return stream;
    };
    const peerConfig=config=>({...config,bundlePolicy:'max-bundle',rtcpMuxPolicy:'require'});
    function receiveTrack(voice,event){
      if(active!==voice)return;
      // Keep the browser's adaptive jitter buffer. Do not amplify the remote signal.
      const stream=event.streams[0]||new MediaStream([event.track]);
      if(output.srcObject!==stream)output.srcObject=stream;
      if(voice.teacher){
        output.muted=!voice.allowed;
        if(voice.allowed)void output.play().catch(()=>{});
      }else{
        void output.play().then(()=>{status('Teacher is speaking privately.');caption();}).catch(()=>{status('Tap Listen to teacher to hear the audio.');caption();});
      }
    }
    function connectionStatus(voice){
      if(active!==voice)return;
      const state=voice.pc.connectionState;
      if(state==='connected'){
        status(voice.teacher?'Microphone connected. Only this student can hear you.':output.paused?'Connected. Tap Listen to teacher.':'Teacher is speaking privately.');
      }else if(state==='disconnected')status('Network interrupted. Reconnecting audio…');
      else if(state==='failed')status('Audio connection failed. Restart the microphone; restrictive networks may need a relay.');
      else if(state!=='closed')status('Connecting privately…');
    }
    const status=text=>{const el=root.querySelector('[data-reading-voice-status]');if(el)el.textContent=text;};
    const caption=()=>{
      const button=root.querySelector('[data-read="voice"]');
      if(button)button.textContent=active?.teacher?'Stop microphone':'Turn on microphone';
      const playback=root.querySelector('[data-read="voice-play"]');
      if(playback){playback.hidden=!active||active.teacher;playback.textContent=output.paused?'Listen to teacher':'Mute teacher';}
      const request=root.querySelector('[data-read="voice-request"]');
      if(request){request.hidden=!active||active.teacher;request.disabled=!!active?.requested&&!active?.allowed;request.textContent=active?.allowed?(active.stream?'Mute my microphone':'Turn on my microphone'):active?.requested?'Waiting for teacher approval…':'Request microphone';}
      const grant=root.querySelector('[data-read="voice-grant"]');
      if(grant){grant.hidden=!active?.teacher||!active.requested&&!active.allowed;grant.textContent=active?.allowed?'Mute student':'Allow student microphone';}
    };
    function stopStudentMic(voice){
      voice.stream?.getTracks().forEach(track=>track.stop());voice.stream=null;
      void voice.sender?.replaceTrack(null).catch(()=>{});
    }
    function studentPermission(voice,offer){
      voice.requested=!!offer.requested;voice.allowed=!!offer.allowed;
      if(!voice.allowed&&voice.stream)stopStudentMic(voice);
      caption();
    }
    function stop(){
      generation++;
      const voice=active;active=null;
      voice?.stream?.getTracks().forEach(track=>track.stop());voice?.pc?.close();
      output.pause();output.srcObject=null;output.muted=false;
      if(voice?.teacher&&voice.sessionId)void call('readingVoiceStop',{attemptId:voice.attemptId,sessionId:voice.sessionId}).catch(()=>{});
      status('');caption();
    }
    async function toggleTeacher(attemptId){
      if(active?.teacher){stop();return;}
      if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection)throw Error('Microphone and WebRTC are unavailable in this browser.');
      stop();
      const version=generation,voice={teacher:true,attemptId};
      active=voice;caption();status('Connecting microphone…');
      try{
        const stream=await capture();
        if(generation!==version){stream.getTracks().forEach(track=>track.stop());return;}
        voice.stream=stream;
        const config=await call('readingVoiceConfig',{attemptId});
        if(generation!==version)return;
        const pc=new RTCPeerConnection(peerConfig(config));voice.pc=pc;
        const transceiver=pc.addTransceiver(stream.getAudioTracks()[0],{direction:'sendrecv',streams:[stream]});
        voice.sender=transceiver.sender;preferSpeech(transceiver);
        output.muted=true;
        pc.ontrack=event=>receiveTrack(voice,event);
        pc.onconnectionstatechange=()=>connectionStatus(voice);
        await pc.setLocalDescription(await pc.createOffer());await tuneSender(voice.sender);await iceReady(pc);
        if(generation!==version)return;
        const signal=await call('readingVoiceStart',{attemptId,offer:pc.localDescription.sdp});
        if(generation!==version){void call('readingVoiceStop',{attemptId,sessionId:signal.sessionId}).catch(()=>{});return;}
        voice.sessionId=signal.sessionId;status('Waiting for the student to connect…');
      }catch(error){if(active===voice){stop();throw error;}}
    }
    async function pollHost(){
      const voice=active;
      if(!voice?.teacher||!voice.sessionId||busy)return;
      const permissionVersion=voice.permissionVersion||0;
      busy=true;
      try{
        const result=await call('readingVoiceHost',{attemptId:voice.attemptId,sessionId:voice.sessionId});
        if(active===voice&&result.answer&&!voice.pc.remoteDescription){await voice.pc.setRemoteDescription({type:'answer',sdp:result.answer});await tuneSender(voice.sender);}
        if(active===voice&&permissionVersion===(voice.permissionVersion||0)){voice.requested=!!result.requested;const wasAllowed=voice.allowed;voice.allowed=!!result.allowed;output.muted=!voice.allowed;if(voice.allowed&&!wasAllowed&&output.srcObject)void output.play().catch(()=>{});caption();}
      }catch(error){if(active===voice&&[403,404,409].includes(error.status)){stop();status('Voice session ended.');}}
      finally{busy=false;}
    }
    async function receive(attemptId,offer){
      if(!offer){if(active&&!active.teacher)stop();return;}
      if(active?.sessionId===offer.sessionId){studentPermission(active,offer);return;}
      stop();const version=generation,voice={attemptId,sessionId:offer.sessionId};active=voice;
      caption();status('Connecting to teacher audio…');
      try{
        const config=await call('readingVoiceConfig',{attemptId});
        if(generation!==version)return;
        const pc=new RTCPeerConnection(peerConfig(config));voice.pc=pc;
        pc.ontrack=event=>receiveTrack(voice,event);
        pc.onconnectionstatechange=()=>connectionStatus(voice);
        await pc.setRemoteDescription({type:'offer',sdp:offer.offer});
        const transceiver=pc.getTransceivers().find(t=>t.receiver.track.kind==='audio');
        if(transceiver){transceiver.direction='sendrecv';voice.sender=transceiver.sender;preferSpeech(transceiver);}
        await pc.setLocalDescription(await pc.createAnswer());await tuneSender(voice.sender);await iceReady(pc);
        if(generation===version){await call('readingVoiceAnswer',{attemptId,sessionId:offer.sessionId,answer:pc.localDescription.sdp});studentPermission(voice,offer);}
      }catch(error){if(active===voice){stop();status(error.message);}}
    }
    async function togglePlayback(){
      if(!output.srcObject)return;
      if(output.paused)await output.play();else output.pause();
      caption();
    }
    async function requestStudent(){
      const voice=active;if(!voice||voice.teacher)return;
      if(!voice.allowed){await call('readingVoiceRequest',{attemptId:voice.attemptId,sessionId:voice.sessionId});voice.requested=true;caption();return;}
      if(voice.stream){stopStudentMic(voice);caption();return;}
      if(!voice.sender)throw Error('Microphone connection is not ready yet.');
      const stream=await capture();
      if(active!==voice||!voice.allowed){stream.getTracks().forEach(track=>track.stop());return;}
      voice.stream=stream;
      try{await voice.sender.replaceTrack(stream.getAudioTracks()[0]);await tuneSender(voice.sender);}catch(error){stopStudentMic(voice);throw error;}
      caption();
    }
    async function grantStudent(){
      const voice=active;if(!voice?.teacher)return;
      voice.permissionVersion=(voice.permissionVersion||0)+1;
      const allowed=!voice.allowed;if(!allowed)output.muted=true;
      await call('readingVoicePermission',{attemptId:voice.attemptId,sessionId:voice.sessionId,allowed});
      voice.allowed=allowed;voice.requested=false;output.muted=!allowed;
      if(allowed)void output.play().catch(()=>{});
      caption();
    }
    return {stop,toggleTeacher,pollHost,receive,togglePlayback,requestStudent,grantStudent};
  }
  return {create};
})();
