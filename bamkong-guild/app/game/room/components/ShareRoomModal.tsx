// app/game/room/components/ShareRoomModal.tsx
'use client';

import React, { useState } from 'react';
import { domToPng } from 'modern-screenshot'; 
import { Camera, Download, Send, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { shareRoomToDiscord } from '../actions';
import { SHARE_COOLDOWN_MINUTES } from '../constants/share';
import GameModal from '../../components/GameModal';

const MAX_UPLOAD_BYTES = 3.5 * 1024 * 1024;

interface ShareRoomModalProps {
  roomRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  userName: string;
}

export default function ShareRoomModal({ roomRef, onClose, userName }: ShareRoomModalProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isSending, setIsSending] = useState(false);

  /** 디스코드 전송용: PNG dataURL → JPEG Blob (가로 최대 1920px) */
  async function compressForDiscord(dataUrl: string, maxWidth = 1920, quality = 0.85): Promise<Blob> {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();

    const ratio = Math.min(1, maxWidth / img.naturalWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * ratio);
    canvas.height = Math.round(img.naturalHeight * ratio);

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('캔버스를 생성할 수 없습니다.');

    // JPEG는 투명도가 없으므로 배경색을 먼저 칠함
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('이미지 변환에 실패했습니다.'))),
        'image/jpeg',
        quality,
      );
    });
  }

  const handleCapture = async () => {
    if (!roomRef.current) return;
    setIsCapturing(true);
    
    try {
      // 💡 Turbopack 환경과 oklab 색상 충돌을 모두 우회하는 최적화된 캡처 실행
      const dataUrl = await domToPng(roomRef.current, {
        scale: 2, // 1920x1080 고화질 대응 (pixelRatio 역할)
        backgroundColor: '#1c1917', // 빈 공간 발생 시 배경색
        fetch: {
          bypassingCache: true, // 이미지 캐시 충돌 방지
        },
        // Framer Motion 요소의 크기 틀어짐 방지
        style: {
          transform: 'none',
        }
      });
      
      setPreviewUrl(dataUrl);
    } catch (error) {
      console.error('캡처 실패:', error);
      toast.error('화면 캡처에 실패했습니다. (관리자에게 문의해 주세요)');
    } finally {
      setIsCapturing(false);
    }
  };

  const handleDownload = () => {
    if (!previewUrl) return;
    const link = document.createElement('a');
    link.href = previewUrl;
    link.download = `${userName}_bamkong_room.png`;
    link.click();
  };

    const handleDiscordShare = async () => {
    if (!previewUrl) return;
    setIsSending(true);

    try {
      const blob = await compressForDiscord(previewUrl);
      if (blob.size > MAX_UPLOAD_BYTES) {
        toast.error('이미지 용량이 너무 큽니다. 다시 캡처해 주세요.');
        return;
      }

      const formData = new FormData();
      formData.append('file', blob, 'room.jpg');

      const result = await shareRoomToDiscord(formData);
      if (result.ok) {
        toast.success(result.message);
        onClose();
      } else {
        toast.error(result.message);
      }
    } catch (error) {
      console.error('디스코드 전송 실패:', error);
      toast.error('디스코드 전송에 실패했습니다.');
    } finally {
      setIsSending(false);
    }
  };

  const isBusy = isCapturing || isSending;

  return (
    <GameModal
      isOpen
      onClose={onClose}
      title="내 방 자랑하기"
      Icon={Camera}
      size="max-w-2xl"
      closeDisabled={isBusy}
    >
      <div className="p-5 sm:p-7 flex flex-col items-center justify-center min-h-[280px]">
        {!previewUrl ? (
          <button
            onClick={handleCapture}
            disabled={isCapturing}
            className="group flex flex-col items-center gap-4 p-6 rounded-3xl border-2 border-dashed border-[#e2cfad] hover:border-amber-400 hover:bg-amber-50/60 transition-colors w-full max-w-sm"
          >
            <span className="grid place-items-center w-20 h-20 rounded-full bg-gradient-to-b from-amber-300 to-orange-500 shadow-[0_4px_0_#b45309] text-white group-hover:scale-105 transition-transform">
              {isCapturing ? <Loader2 className="w-8 h-8 animate-spin" /> : <Camera className="w-8 h-8" />}
            </span>
            <span className="font-black text-[#5c3a16]">
              {isCapturing ? '방을 촬영하는 중...' : '눌러서 지금 방을 캡처하기'}
            </span>
            <span className="text-xs font-bold text-[#a8865c] break-keep">캡처한 사진은 저장하거나 디스코드에 바로 자랑할 수 있어요</span>
          </button>
        ) : (
          <div className="w-full flex flex-col gap-5">
            <img src={previewUrl} alt="캡처한 내 방 미리보기" className="w-full rounded-2xl border-4 border-white shadow-[0_12px_28px_-12px_rgba(92,58,22,0.55)] object-contain bg-[#2a1a0b]" />
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={handleDownload}
                disabled={isSending}
                className="flex items-center justify-center gap-2 py-3 rounded-2xl font-black bg-white text-[#5c3a16] border border-[#e8d5b5] border-b-4 border-b-[#d9c19a] hover:bg-[#fff6e6] active:translate-y-[2px] active:border-b-2 transition-all disabled:opacity-50"
              >
                <Download className="w-5 h-5" /> 이미지 저장
              </button>
              <button
                onClick={handleDiscordShare}
                disabled={isSending}
                className="flex items-center justify-center gap-2 py-3 rounded-2xl font-black text-white bg-gradient-to-b from-[#6b77f5] to-[#5865F2] border-b-4 border-[#3c46b8] hover:brightness-105 active:translate-y-[2px] active:border-b-2 transition-all disabled:opacity-50"
              >
                {isSending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                {isSending ? '전송 중...' : '디스코드 자랑하기'}
              </button>
            </div>
            <p className="-mt-2 text-center text-xs font-bold text-[#a8865c] break-keep">디스코드 자랑은 {SHARE_COOLDOWN_MINUTES}분에 한 번 할 수 있어요</p>
            <button onClick={() => setPreviewUrl(null)} disabled={isSending} className="self-center text-xs font-bold text-[#a8865c] hover:text-[#5c3a16] underline underline-offset-4 disabled:opacity-50">
              다시 찍기
            </button>
          </div>
        )}
      </div>
    </GameModal>
  );
}
