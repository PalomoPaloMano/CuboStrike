/**
 * Real WebRTC Peer-to-Peer Voice Chat Manager using WebSocket signaling.
 */
export class VoiceChatManager {
  private ws: WebSocket | null = null;
  private localStream: MediaStream | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private remoteAudioEls = new Map<string, HTMLAudioElement>();
  private mutedPeers = new Set<string>();

  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private vadTimer: number | null = null;

  public enabled = false;
  public pushToTalk = false;
  public pttActive = false;
  public isSpeaking = false;
  public onSpeakingChange?: (speaking: boolean) => void;
  public onStatusChange?: (status: 'off' | 'connecting' | 'ready' | 'denied') => void;

  private rtcConfig: RTCConfiguration = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
  };

  public attachSocket(ws: WebSocket) {
    this.ws = ws;
  }

  public async enableMic(): Promise<boolean> {
    if (this.enabled && this.localStream) return true;
    this.onStatusChange?.('connecting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      this.localStream = stream;
      this.enabled = true;
      this.syncTrackMute();
      this.startVad(stream);

      // Attach local tracks to existing peer connections
      for (const pc of this.peers.values()) {
        for (const track of stream.getAudioTracks()) {
          const senders = pc.getSenders();
          if (!senders.some((s) => s.track === track)) {
            pc.addTrack(track, stream);
          }
        }
      }

      this.onStatusChange?.('ready');
      return true;
    } catch {
      this.enabled = false;
      this.onStatusChange?.('denied');
      return false;
    }
  }

  public disableMic() {
    this.enabled = false;
    this.isSpeaking = false;
    this.onSpeakingChange?.(false);
    this.sendSpeakingState(false);

    if (this.vadTimer) {
      window.clearInterval(this.vadTimer);
      this.vadTimer = null;
    }
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    this.onStatusChange?.('off');
  }

  public setPushToTalk(ptt: boolean) {
    this.pushToTalk = ptt;
    this.syncTrackMute();
  }

  public setPttPressed(pressed: boolean) {
    this.pttActive = pressed;
    this.syncTrackMute();
  }

  public togglePeerMute(peerId: string): boolean {
    if (this.mutedPeers.has(peerId)) {
      this.mutedPeers.delete(peerId);
    } else {
      this.mutedPeers.add(peerId);
    }
    const audio = this.remoteAudioEls.get(peerId);
    if (audio) {
      audio.muted = this.mutedPeers.has(peerId);
    }
    return this.mutedPeers.has(peerId);
  }

  public isPeerMuted(peerId: string): boolean {
    return this.mutedPeers.has(peerId);
  }

  private syncTrackMute() {
    if (!this.localStream) return;
    const active = this.enabled && (!this.pushToTalk || this.pttActive);
    for (const track of this.localStream.getAudioTracks()) {
      track.enabled = active;
    }
  }

  private startVad(stream: MediaStream) {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new AudioCtx();
      const src = this.audioCtx.createMediaStreamSource(stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 256;
      src.connect(this.analyser);

      const data = new Uint8Array(this.analyser.frequencyBinCount);
      this.vadTimer = window.setInterval(() => {
        if (!this.analyser || !this.enabled) return;
        const canTransmit = !this.pushToTalk || this.pttActive;
        if (!canTransmit) {
          if (this.isSpeaking) {
            this.isSpeaking = false;
            this.onSpeakingChange?.(false);
            this.sendSpeakingState(false);
          }
          return;
        }
        this.analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        const speakingNow = avg > 14;
        if (speakingNow !== this.isSpeaking) {
          this.isSpeaking = speakingNow;
          this.onSpeakingChange?.(speakingNow);
          this.sendSpeakingState(speakingNow);
        }
      }, 120);
    } catch {
      // Ignore VAD init failure on restricted audio contexts
    }
  }

  private sendSpeakingState(speaking: boolean) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'voice:speaking', speaking }));
    }
  }

  private createPeerConnection(peerId: string): RTCPeerConnection {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(this.rtcConfig);
    this.peers.set(peerId, pc);

    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = (e) => {
      if (e.candidate && this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'rtc:ice', targetId: peerId, payload: e.candidate }));
      }
    };

    pc.ontrack = (e) => {
      const stream = e.streams[0];
      if (!stream) return;
      let audio = this.remoteAudioEls.get(peerId);
      if (!audio) {
        audio = document.createElement('audio');
        audio.autoplay = true;
        audio.muted = this.mutedPeers.has(peerId);
        this.remoteAudioEls.set(peerId, audio);
      }
      audio.srcObject = stream;
      audio.play().catch(() => {});
    };

    return pc;
  }

  public async connectToPeer(peerId: string) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const pc = this.createPeerConnection(peerId);
    try {
      const offer = await pc.createOffer({ offerToReceiveAudio: true });
      await pc.setLocalDescription(offer);
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'rtc:offer', targetId: peerId, payload: offer }));
      }
    } catch {
      // Peer negotiation skipped
    }
  }

  public async handleSignal(type: 'rtc:offer' | 'rtc:answer' | 'rtc:ice', fromId: string, payload: unknown) {
    const pc = this.createPeerConnection(fromId);
    try {
      if (type === 'rtc:offer') {
        await pc.setRemoteDescription(new RTCSessionDescription(payload as RTCSessionDescriptionInit));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'rtc:answer', targetId: fromId, payload: answer }));
        }
      } else if (type === 'rtc:answer') {
        await pc.setRemoteDescription(new RTCSessionDescription(payload as RTCSessionDescriptionInit));
      } else if (type === 'rtc:ice' && payload) {
        await pc.addIceCandidate(new RTCIceCandidate(payload as RTCIceCandidateInit));
      }
    } catch {
      // Ignore stale ICE/SDP
    }
  }

  public removePeer(peerId: string) {
    const pc = this.peers.get(peerId);
    if (pc) {
      pc.close();
      this.peers.delete(peerId);
    }
    const audio = this.remoteAudioEls.get(peerId);
    if (audio) {
      audio.srcObject = null;
      this.remoteAudioEls.delete(peerId);
    }
  }

  public dispose() {
    this.disableMic();
    for (const id of [...this.peers.keys()]) {
      this.removePeer(id);
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.ws = null;
  }
}
