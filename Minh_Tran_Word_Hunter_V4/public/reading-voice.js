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
  function create({call,root}){
    let active=null,generation=0,busy=false;
    const output=document.createElement('audio');
    output.autoplay=true;
    const capture=()=>navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:{ideal:1}},video:false});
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
        const pc=new RTCPeerConnection(config);voice.pc=pc;
        pc.addTransceiver(stream.getAudioTracks()[0],{direction:'sendrecv',streams:[stream]});
        output.muted=true;
        pc.ontrack=event=>{if(active!==voice)return;output.srcObject=event.streams[0]||new MediaStream([event.track]);void output.play().catch(()=>{});};
        pc.onconnectionstatechange=()=>{if(active===voice)status(pc.connectionState==='connected'?'Microphone connected. Only this student can hear you.':pc.connectionState==='failed'?'Audio connection failed. The network may require a relay.':'Connecting privately…');};
        await pc.setLocalDescription(await pc.createOffer());await iceReady(pc);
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
        if(active===voice&&result.answer&&!voice.pc.remoteDescription)await voice.pc.setRemoteDescription({type:'answer',sdp:result.answer});
        if(active===voice&&permissionVersion===(voice.permissionVersion||0)){voice.requested=!!result.requested;voice.allowed=!!result.allowed;output.muted=!voice.allowed;caption();}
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
        const pc=new RTCPeerConnection(config);voice.pc=pc;
        pc.ontrack=event=>{
          if(active!==voice)return;
          output.srcObject=event.streams[0]||new MediaStream([event.track]);
          output.play().then(()=>{status('Teacher is speaking privately.');caption();}).catch(()=>{status('Tap Listen to teacher to hear the audio.');caption();});
        };
        pc.onconnectionstatechange=()=>{if(active===voice&&pc.connectionState==='failed')status('Audio connection failed.');};
        await pc.setRemoteDescription({type:'offer',sdp:offer.offer});
        const transceiver=pc.getTransceivers().find(t=>t.receiver.track.kind==='audio');
        if(transceiver){transceiver.direction='sendrecv';voice.sender=transceiver.sender;}
        await pc.setLocalDescription(await pc.createAnswer());await iceReady(pc);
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
      try{await voice.sender.replaceTrack(stream.getAudioTracks()[0]);}catch(error){stopStudentMic(voice);throw error;}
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
