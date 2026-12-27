import { memo, type CSSProperties } from "react";
import type { CardFrame } from "@/lib/en-garde/cards";
import { LINKS, TITLE_ROLE } from "@/lib/en-garde/content";
import { CARD } from "@/lib/en-garde/rounds";
import { ExternalLink } from "../../ExternalLink";
import { CardSlot, PixelIcon, pixelButton, sameCardProps } from "../ui";

type Props = { frame: CardFrame; blinkOn: boolean; still: boolean };

export const TitleCard = memo(function TitleCard({ frame, blinkOn, still }: Props) {
  const menu = pixelButton("menu", "flex text-ps-10");
  return (
    <CardSlot card={CARD.title} frame={frame}>
      <div className="flex w-full flex-col items-center gap-5 text-center">
        <div className="font-pixel text-ps-10 tracking-[1px] whitespace-nowrap text-muted min-[400px]:tracking-[2px]">FENCE_THE_BUG.EXE · v1.0</div>
        <h1 className="m-0 flex flex-col items-center gap-4">
          <span className="font-pixel text-[clamp(14px,2.6vw,34px)]/[1.3] text-fg [text-shadow:4px_4px_0_var(--color-crimson)]">
            PANAGIOTIS KONTOEIDIS
          </span>
          <span className="font-pixel text-[clamp(min(26px,6.6vw),5.4vw,68px)]/none whitespace-nowrap text-lime [text-shadow:5px_5px_0_var(--color-lime-dk)]">
            FENCE THE BUG
          </span>
        </h1>
        <div className="flex flex-col gap-1 font-vt text-[clamp(22px,2.2vw,30px)]/[1.15]">
          <span>Welcome to</span>
          <span className="text-gold">A Full Stack Developer&apos;s Game</span>
        </div>
        <p className="m-0 -mt-1 flex flex-col items-center gap-x-2.5 font-vt text-vt-body/[1.15] min-[600px]:flex-row">
          <span className="text-balance">{TITLE_ROLE[0]}</span>
          <span aria-hidden="true" className="hidden text-dim min-[600px]:inline">·</span>
          <span className="text-muted">{TITLE_ROLE[1]}</span>
        </p>
        <nav aria-label="Main menu" className="flex flex-wrap justify-center gap-3.5">
          <ExternalLink href={LINKS.github} className={menu}>
            <PixelIcon name="term" size={24} />
            GITHUB
          </ExternalLink>
          <ExternalLink href={LINKS.linkedin} className={menu}>
            <PixelIcon name="inbox" size={24} />
            LINKEDIN
          </ExternalLink>
          {LINKS.email && (
            <a href={`mailto:${LINKS.email}`} className={menu}>
              <PixelIcon name="mail" size={24} />
              EMAIL
            </a>
          )}
          {LINKS.resume && (
            <a href={LINKS.resume} download className={menu}>
              <PixelIcon name="scroll" size={24} />
              RESUME
            </a>
          )}
        </nav>
        <StartPrompt blinkOn={blinkOn} still={still} />
      </div>
    </CardSlot>
  );
}, sameCardProps);

/** Attract-mode prompt, as on an idle cabinet: a hard-blinking call to action over the steady rules. */
function StartPrompt({ blinkOn, still }: { blinkOn: boolean; still: boolean }) {
  return (
    <div aria-hidden="true" className="mt-1 flex flex-col items-center gap-2.5 font-pixel">
      <span
        className="arcade-outline text-[clamp(13px,1.15vw,17px)] tracking-[3px] text-gold"
        style={{ "--arcade-drop": "var(--color-gold-dk)", visibility: still || blinkOn ? "visible" : "hidden" } as CSSProperties}
      >
        SCROLL TO START
      </span>
    </div>
  );
}
