"use client";

import { appPath } from "@/lib/app-path";

export function LeopardWavingSprite({ className = "" }: { className?: string }) {
  return (
    <>
      <div
        role="img"
        aria-label="BAMBAM จองรถ"
        className={`leopard-waving-sprite ${className}`}
        style={{ backgroundImage: `url("${appPath("/brand/bam-leopard-waving.png")}")` }}
      />
      <style jsx>{`
        .leopard-waving-sprite {
          background-repeat: no-repeat;
          background-size: 400% 400%;
          background-position: 0% 0%;
          animation: leopardWave16 1.6s steps(1) infinite;
        }
        @keyframes leopardWave16 {
          0% { background-position: 0% 0%; }
          6.25% { background-position: 33.3333% 0%; }
          12.5% { background-position: 66.6667% 0%; }
          18.75% { background-position: 100% 0%; }
          25% { background-position: 0% 33.3333%; }
          31.25% { background-position: 33.3333% 33.3333%; }
          37.5% { background-position: 66.6667% 33.3333%; }
          43.75% { background-position: 100% 33.3333%; }
          50% { background-position: 0% 66.6667%; }
          56.25% { background-position: 33.3333% 66.6667%; }
          62.5% { background-position: 66.6667% 66.6667%; }
          68.75% { background-position: 100% 66.6667%; }
          75% { background-position: 0% 100%; }
          81.25% { background-position: 33.3333% 100%; }
          87.5% { background-position: 66.6667% 100%; }
          93.75% { background-position: 100% 100%; }
          100% { background-position: 0% 0%; }
        }
      `}</style>
    </>
  );
}

export function LeopardDriveSprite({ className = "" }: { className?: string }) {
  return (
    <>
      <div
        role="img"
        aria-label="BAMBAM จองรถ"
        className={`leopard-drive-sprite ${className}`}
        style={{ backgroundImage: `url("${appPath("/brand/bam-leopard-driving.webp")}")` }}
      />
      <style jsx>{`
        .leopard-drive-sprite {
          background-repeat: no-repeat;
          background-size: 400% 400%;
          background-position: 0% 0%;
          animation: leopardDrive16 1.6s steps(1) forwards;
        }
        @keyframes leopardDrive16 {
          0% { background-position: 0% 0%; }
          6.25% { background-position: 33.3333% 0%; }
          12.5% { background-position: 66.6667% 0%; }
          18.75% { background-position: 100% 0%; }
          25% { background-position: 0% 33.3333%; }
          31.25% { background-position: 33.3333% 33.3333%; }
          37.5% { background-position: 66.6667% 33.3333%; }
          43.75% { background-position: 100% 33.3333%; }
          50% { background-position: 0% 66.6667%; }
          56.25% { background-position: 33.3333% 66.6667%; }
          62.5% { background-position: 66.6667% 66.6667%; }
          68.75% { background-position: 100% 66.6667%; }
          75% { background-position: 0% 100%; }
          81.25% { background-position: 33.3333% 100%; }
          87.5% { background-position: 66.6667% 100%; }
          93.75% { background-position: 100% 100%; }
          100% { background-position: 0% 0%; }
        }
      `}</style>
    </>
  );
}
