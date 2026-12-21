'use client';

import {useEffect,useRef,useState} from 'react';
import type {KeyboardEvent as ReactKeyboardEvent,PointerEvent as ReactPointerEvent} from 'react';
import {createCameraRequestGate,stopMediaStream} from '@/lib/camera-session.mjs';

type CameraCaptureProps={
  onCapture:(file:File)=>void|Promise<void>;
  onLibrary:()=>void;
};

type CameraMode='permission'|'starting'|'live'|'denied'|'unavailable';

export default function CameraCapture({onCapture,onLibrary}:CameraCaptureProps){
  const [mode,setMode]=useState<CameraMode>('permission');
  const [stream,setStream]=useState<MediaStream|null>(null);
  const [message,setMessage]=useState('');
  const [progress,setProgress]=useState(0);
  const videoRef=useRef<HTMLVideoElement>(null);
  const holdRef=useRef({startedAt:0,frame:0,active:false,fired:false});
  const captureLock=useRef(false);
  const requestGateRef=useRef(createCameraRequestGate());
  const mountedRef=useRef(true);

  const cancelHold=(updateProgress=true)=>{
    const hold=holdRef.current;
    if(!hold.active)return;
    hold.active=false;
    cancelAnimationFrame(hold.frame);
    if(updateProgress)setProgress(0);
  };

  useEffect(()=>{
    mountedRef.current=true;
    return ()=>{
      mountedRef.current=false;
      requestGateRef.current.invalidate();
    };
  },[]);

  useEffect(()=>{
    const video=videoRef.current;
    if(!stream||!video)return;
    video.srcObject=stream;
    video.play().catch(()=>{
      if(mountedRef.current)setMessage('The camera preview could not start. Retry camera access.');
    });
    return ()=>{
      stopMediaStream(stream);
      if(video.srcObject===stream)video.srcObject=null;
    };
  },[stream]);

  useEffect(()=>{
    if(!stream)return;
    const tracks=stream.getVideoTracks();
    const onEnded=()=>{
      if(mode!=='live')return;
      holdRef.current.active=false;
      cancelAnimationFrame(holdRef.current.frame);
      setProgress(0);
      requestGateRef.current.invalidate();
      setMode('unavailable');
      setMessage('The camera connection ended. Re-enable camera access or choose a photo instead.');
      setStream(null);
    };
    tracks.forEach(track=>track.addEventListener('ended',onEnded));
    return ()=>tracks.forEach(track=>track.removeEventListener('ended',onEnded));
  },[stream,mode]);

  useEffect(()=>{
    const onBlur=()=>cancelHold();
    const onVisibility=()=>{
      if(!document.hidden)return;
      requestGateRef.current.invalidate();
      cancelHold();
      setStream(current=>{
        stopMediaStream(current);
        return null;
      });
      setMode('permission');
      setMessage('Camera paused when the app went into the background. Enable it again to continue.');
    };
    window.addEventListener('blur',onBlur);
    document.addEventListener('visibilitychange',onVisibility);
    return ()=>{
      window.removeEventListener('blur',onBlur);
      document.removeEventListener('visibilitychange',onVisibility);
      requestGateRef.current.invalidate();
      cancelHold(false);
    };
  },[]);

  const enableCamera=async()=>{
    setMessage('');
    if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){
      setMode('unavailable');
      setMessage('Camera access requires a supported browser and a secure HTTPS connection. You can choose a photo instead.');
      return;
    }
    const requestId=requestGateRef.current.begin();
    setMode('starting');
    try{
      const next=await navigator.mediaDevices.getUserMedia({
        audio:false,
        video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}
      });
      if(!mountedRef.current||!requestGateRef.current.isCurrent(requestId)||document.hidden){
        stopMediaStream(next);
        return;
      }
      setStream(next);
      setMode('live');
    }catch(error){
      if(!mountedRef.current||!requestGateRef.current.isCurrent(requestId))return;
      const name=error instanceof Error?error.name:'';
      if(name==='NotAllowedError'||name==='PermissionDeniedError'||name==='SecurityError'){
        setMode('denied');
        setMessage('Camera access was denied. Allow camera access for this site in Safari website settings or iPhone Settings, then retry.');
      }else{
        setMode('unavailable');
        setMessage(name==='NotFoundError'?'No available camera was found. Choose a photo instead.':'The camera could not start. Close other apps using the camera, then retry or choose a photo.');
      }
    }
  };

  const captureFrame=async()=>{
    if(captureLock.current)return;
    captureLock.current=true;
    const video=videoRef.current;
    if(!video||!video.videoWidth||!video.videoHeight){
      captureLock.current=false;
      holdRef.current.fired=false;
      setMessage('The camera is not ready yet. Keep the preview open and try again.');
      setProgress(0);
      return;
    }
    try{
      const canvas=document.createElement('canvas');
      canvas.width=video.videoWidth;
      canvas.height=video.videoHeight;
      const context=canvas.getContext('2d');
      if(!context)throw new Error('Photo capture is unavailable.');
      context.drawImage(video,0,0,canvas.width,canvas.height);
      const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',0.9));
      if(!blob)throw new Error('The camera could not create a photo. Try again.');
      const file=new File([blob],'meal-photo.jpg',{type:'image/jpeg',lastModified:Date.now()});
      setStream(current=>{
        stopMediaStream(current);
        return null;
      });
      setMode('permission');
      setProgress(0);
      await onCapture(file);
      holdRef.current.fired=false;
    }catch(error){
      holdRef.current.fired=false;
      setMessage(error instanceof Error?error.message:'Photo capture failed. Try again.');
      setProgress(0);
    }finally{
      captureLock.current=false;
    }
  };

  const beginHold=(event:ReactPointerEvent<HTMLButtonElement>|ReactKeyboardEvent<HTMLButtonElement>)=>{
    if('button' in event&&event.button!==0)return;
    const hold=holdRef.current;
    if(hold.active||hold.fired||captureLock.current)return;
    event.preventDefault();
    hold.active=true;
    hold.startedAt=performance.now();
    const render=(now:number)=>{
      if(!hold.active)return;
      const value=Math.min(1,(now-hold.startedAt)/3000);
      setProgress(value);
      if(value>=1){
        hold.active=false;
        hold.fired=true;
        void captureFrame();
        return;
      }
      hold.frame=requestAnimationFrame(render);
    };
    hold.frame=requestAnimationFrame(render);
  };

  if(mode==='live'){
    return <section className="camera-first camera-live" aria-label="Meal camera">
      <video ref={videoRef} autoPlay muted playsInline aria-label="Live rear camera preview"/>
      <div className="camera-live-label">MYDIET <span>·</span> MEAL CAPTURE</div>
      {message&&<p className="camera-live-message" role="status">{message}</p>}
      <div className="camera-capture-controls">
        <button className="camera-hold-button" type="button" aria-label="Hold for three seconds to capture"
          onPointerDown={beginHold} onPointerUp={()=>cancelHold()} onPointerLeave={()=>cancelHold()} onPointerCancel={()=>cancelHold()}
          onKeyDown={event=>{if((event.key===' '||event.key==='Enter')&&!event.repeat)beginHold(event);}}
          onKeyUp={event=>{if(event.key===' '||event.key==='Enter')cancelHold();}}
          onContextMenu={event=>event.preventDefault()}/>
        <div className="camera-hold-track" role="progressbar" aria-label="Capture hold progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress*100)}>
          <span className="camera-hold-fill" style={{transform:`scaleX(${progress})`}}/>
        </div>
        <span className="camera-hold-hint">HOLD TO CAPTURE</span>
        <button className="camera-library-link" type="button" onClick={()=>{cancelHold();onLibrary();}}>Choose from library</button>
      </div>
    </section>;
  }

  return <section className="camera-first camera-permission" aria-label="Camera access">
    <div className="camera-permission-copy">
      <span className="eyebrow">MYDIET / CAMERA</span>
      <h1>Make your meal <em>count.</em></h1>
      <p>Enable your camera to photograph a meal and receive an itemized nutrition estimate.</p>
      {message&&<p className="camera-permission-message" role="status">{message}</p>}
      <button className="primary camera-enable" type="button" disabled={mode==='starting'} onClick={enableCamera}>
        {mode==='starting'?'Starting camera…':'Enable camera'}
      </button>
      <button className="secondary camera-library" type="button" onClick={onLibrary}>Choose a photo instead</button>
    </div>
    <span className="camera-permission-foot">Food, portions and nutrition are estimates — never measured from a photo.</span>
  </section>;
}
