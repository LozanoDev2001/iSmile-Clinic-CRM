export type TypedPart = { text: string; accent?: boolean };
type Unit = "char" | "word";

// Letters write in as the page loads; words write in when the parent's scroll reveal fires (see .type-char / .type-word in site.css).
const TIMING: Record<Unit, { startMs: number; stepMs: number }> = {
  char: { startMs: 250, stepMs: 40 },
  word: { startMs: 0, stepMs: 60 },
};

type Word = { accent: boolean; space: boolean; glyphs: { text: string; delay: number }[] };

function toWords(parts: TypedPart[], by: Unit): Word[] {
  const { startMs, stepMs } = TIMING[by];
  let index = 0;
  const delay = () => startMs + index++ * stepMs;
  return parts.flatMap(({ text, accent = false }) =>
    text
      .split(/(\s+)/)
      .filter(Boolean)
      .map((chunk) => {
        const space = chunk.trim() === "";
        if (space) return { accent, space, glyphs: [] };
        const glyphs = by === "word" ? [{ text: chunk, delay: delay() }] : [...chunk].map((char) => ({ text: char, delay: delay() }));
        return { accent, space, glyphs };
      }),
  );
}

// Writes the text out letter by letter or word by word; screen readers get the plain sentence.
export function TypedText({ parts, by = "char" }: { parts: TypedPart[]; by?: Unit }) {
  const words = toWords(parts, by);
  const glyphClass = by === "word" ? "type-word" : "type-char";

  return (
    <>
      <span className="sr-only">{parts.map((part) => part.text).join("")}</span>
      <span aria-hidden="true">
        {words.map((word, w) => {
          if (word.space) return " ";
          const Tag = word.accent ? "em" : "span";
          return (
            <Tag key={w} className={`inline-block whitespace-nowrap ${word.accent ? "text-brand-700" : ""}`}>
              {word.glyphs.map(({ text, delay }) => (
                <span key={delay} className={glyphClass} style={{ animationDelay: `${delay}ms` }}>
                  {text}
                </span>
              ))}
            </Tag>
          );
        })}
      </span>
    </>
  );
}
