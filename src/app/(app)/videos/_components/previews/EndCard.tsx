import { rebounderPicture } from "../../choices";

/** The last card: the real product photo, the logo and the words from step 2. Put together here, so it is exact. */
export default function EndCard({ color, words }: { color: string; words: string }) {
  return (
    <div className="pv-end" role="img" aria-label={`End card: ${words}, the rebounder with ${color} bungees, the logo and leapsandrebounds.com`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="pv-end-logo" src="/brand/logo.png" alt="" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="pv-end-photo" src={rebounderPicture(color)} alt="" />
      <strong>{words}</strong>
      <span>leapsandrebounds.com</span>
    </div>
  );
}
