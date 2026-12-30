import { Fragment, type TextareaHTMLAttributes } from "react";
import { HEADING } from "../../detail";

/**
 * A text area whose headings are bold, which a text area cannot do by itself. The same text lies behind it, unseen
 * but for the headings, drawn with a thicker line. A bold font would be wider, and the cursor would stand beside its
 * letter. The text behind also gives the box its height, so nothing has to be scrolled inside it.
 */
export default function PromptText({ value, ...rest }: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "className"> & { value: string }) {
  return (
    <div className="pr-text">
      <div className="input" aria-hidden="true">{value.split("\n").map((line, i) => <Fragment key={i}>{HEADING.test(line) ? <b>{line}</b> : line}{"\n"}</Fragment>)}</div>
      <textarea className="input" value={value} {...rest} />
    </div>
  );
}
