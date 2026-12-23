import { useEffect, useState, type CSSProperties } from "react";
import { getGameHue, getGameInitials } from "../../lib/format";

interface CoverArtProps {
  name: string;
  seed: string;
  src: string | null | undefined;
  className?: string;
}

export function CoverArt({ name, seed, src, className = "" }: CoverArtProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const hue = getGameHue(seed);
  const style = { "--cover-hue": hue } as CSSProperties;
  const showImage = Boolean(src) && !failed;

  return (
    <div className={`cover-art ${className}`} style={style}>
      {showImage ? (
        <img
          src={src!}
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="cover-art__initials" aria-hidden="true">
          {getGameInitials(name)}
        </span>
      )}
    </div>
  );
}
