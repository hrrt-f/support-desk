import type { ReactNode } from "react";

// Flat drawings on a 64 by 64 grid, lit from the left. The first word found in the item's name picks one.
const steel = "#aeb8d3", dark = "#2a3358", wood = "#c98a55", cream = "#f6ead2", blue = "#4d74e8", moss = "#7f9b6a", copper = "#d3794c", red = "#d5493a";
const shade = "#11183a22";
const DRAWINGS: [string, ReactNode][] = [
  ["mug", <><path d="M43 26h6a7 7 0 0 1 7 7v3a7 7 0 0 1-7 7h-6v-5h5a3 3 0 0 0 3-3v-1a3 3 0 0 0-3-3h-5z" fill="#68835a" /><path d="M14 18h30v26a8 8 0 0 1-8 8H22a8 8 0 0 1-8-8z" fill={moss} /><path d="M36 18h8v26a8 8 0 0 1-8 8z" fill={shade} /><ellipse cx="29" cy="18" rx="15" ry="4" fill="#5d7650" /></>],
  ["towel", <><path d="M14 12h36v40H14z" fill={cream} /><path d="M14 19h36v3H14zM14 25h36v3H14zM14 42h36v3H14z" fill={blue} /><path d="M38 12h12v40H38z" fill={shade} /></>],
  ["skillet", <><path d="M41 37l15 15a3 3 0 0 1-4 4L37 41z" fill={dark} /><circle cx="27" cy="27" r="19" fill={dark} /><circle cx="27" cy="27" r="14.5" fill="#424d78" /><path d="M17 24a11 11 0 0 1 9-8" stroke="#8f9ac2" strokeWidth="2.5" strokeLinecap="round" fill="none" /></>],
  ["plate", <><ellipse cx="32" cy="45" rx="24" ry="7" fill={steel} /><ellipse cx="32" cy="40" rx="24" ry="7" fill="#fff" stroke={blue} strokeWidth="2" /><ellipse cx="32" cy="33" rx="24" ry="7" fill="#fff" stroke={blue} strokeWidth="2" /><ellipse cx="32" cy="26" rx="24" ry="7" fill="#fff" stroke={blue} strokeWidth="2" /><ellipse cx="32" cy="26" rx="14" ry="3.5" fill="#e3e9fb" /></>],
  ["bowl", <><path d="M8 26h48c0 14-9 24-19 25v3H27v-3C17 50 8 40 8 26z" fill={cream} /><path d="M40 26h16c0 14-9 24-19 25 4-6 4-15 3-25z" fill={shade} /><ellipse cx="32" cy="26" rx="24" ry="5" fill="#e3d2b0" /><g fill={wood}><circle cx="18" cy="37" r="1.5" /><circle cx="26" cy="43" r="1.5" /><circle cx="31" cy="35" r="1.5" /><circle cx="41" cy="41" r="1.5" /><circle cx="46" cy="34" r="1.5" /></g></>],
  ["kettle", <><path d="M42 24c9 0 14 4 14 14v8h-5v-8c0-6-3-9-9-9z" fill={dark} /><path d="M19 40C10 38 12 24 5 20l3-4c10 5 8 15 14 17z" fill="#3a5dcb" /><path d="M20 24h23l5 28H15z" fill={blue} /><path d="M35 24h8l5 28H36z" fill={shade} /><path d="M22 20h19v4H22z" fill="#3a5dcb" /><path d="M29 14h5v6h-5z" fill={dark} /></>],
  ["carafe", <><path d="M25 8h14v14c8 4 12 11 12 19 0 9-6 14-19 14s-19-5-19-14c0-8 4-15 12-19z" fill="#d5e4f7" /><path d="M15 36h34c2 13-4 19-17 19S13 49 15 36z" fill="#8fbdea" /><path d="M39 8v14c8 4 12 11 12 19 0 9-6 14-15 14 5-10 3-24 0-33V8z" fill={shade} /><path d="M22 8h20v4H22z" fill={wood} /></>],
  ["pepper", <><path d="M25 20h14l3 32H22z" fill="#8c5a33" /><path d="M34 20h5l3 32h-7z" fill={shade} /><path d="M24 30h16v4H24z" fill="#6f4526" /><circle cx="32" cy="14" r="7" fill="#8c5a33" /><circle cx="32" cy="6" r="3" fill={steel} /></>],
  ["knife", <><path d="M8 44L42 12c4 8 0 16-8 22L18 48z" fill={steel} /><path d="M8 44L42 12l-4 12-24 21z" fill="#d6dcec" /><path d="M8 44l10 4-4 10c-6 2-10-3-8-7z" fill={dark} /></>],
  ["dutch", <><path d="M4 30h8v5H4zM52 30h8v5h-8z" fill="#a83325" /><path d="M10 28h44v18a7 7 0 0 1-7 7H17a7 7 0 0 1-7-7z" fill={red} /><path d="M42 28h12v18a7 7 0 0 1-7 7h-6z" fill={shade} /><path d="M10 25c2-8 12-11 22-11s20 3 22 11z" fill="#e2604f" /><path d="M28 9h8v5h-8z" fill={dark} /></>],
  ["spatula", <><path d="M28 28h7v30h-7z" fill={wood} /><path d="M21 6h16c4 0 6 3 6 6v14c0 4-3 6-6 6H25c-4 0-6-3-6-6V8c0-1 1-2 2-2z" fill={red} /><path d="M35 6h2c4 0 6 3 6 6v14c0 4-3 6-6 6h-4z" fill={shade} /></>],
  ["bread", <><path d="M6 30c0-11 7-15 16-15h20c9 0 16 4 16 15v20H6z" fill={cream} /><path d="M46 15c8 1 12 6 12 15v20H46z" fill={shade} /><path d="M6 33h52v2H6z" fill="#cdb98f" /><path d="M26 38h12v4H26z" fill={wood} /><path d="M6 50h52v4H6z" fill={wood} /></>],
  ["saucepan", <><path d="M40 30h22v5H40z" fill={dark} /><path d="M6 24h36v20a7 7 0 0 1-7 7H13a7 7 0 0 1-7-7z" fill={copper} /><path d="M32 24h10v20a7 7 0 0 1-7 7h-4z" fill={shade} /><ellipse cx="24" cy="24" rx="18" ry="4" fill="#a4552e" /></>],
  ["rice", <><path d="M10 26h44v20a8 8 0 0 1-8 8H18a8 8 0 0 1-8-8z" fill="#fff" stroke={steel} strokeWidth="2" /><path d="M10 26c1-9 10-14 22-14s21 5 22 14z" fill={steel} /><path d="M27 8h10v5H27z" fill={dark} /><path d="M25 36h14v9H25z" fill={dark} /><circle cx="32" cy="40.5" r="2" fill={red} /></>],
  ["sheet", <><path d="M12 20h46l-6 22H6z" fill={steel} /><path d="M15 23h38l-4 15H11z" fill="#d6dcec" /><path d="M6 42h46v5H6z" fill="#8591b5" /></>],
  ["wok", <><path d="M46 27l14-8 2 4-13 9z" fill={wood} /><path d="M4 26h46c-1 14-10 24-23 24S5 40 4 26z" fill={dark} /><ellipse cx="27" cy="26" rx="23" ry="5" fill="#424d78" /></>],
];
const drawing = (item: string) => DRAWINGS.find(([word]) => item.toLowerCase().includes(word))?.[1];

export const Product = ({ item }: { item: string }) => <svg className="product" viewBox="0 0 64 64" aria-hidden="true">{drawing(item)}</svg>;

/** The photo a customer attached, drawn: the item on a table with its damage. */
export function Photo({ item, problem }: { item: string; problem: "crack" | "bend" }) {
  return (
    <svg className="photo" viewBox="0 0 120 84" role="img" aria-label={`Photo of the ${item}, ${problem === "crack" ? "cracked" : "bent"}`}>
      {problem === "bend" ? (
        <>
          <path fill="#d9b48c" d="M-200 0h520v84h-520z" /><path d="M-200 27h520M-200 57h520" stroke="#c79f74" strokeWidth="1.5" />
          <path d="M44 46h23q9 0 14 9l8 14" fill="none" stroke="#11183a22" strokeWidth="8" strokeLinecap="round" />
          <path d="M44 42h23q9 0 14 9l8 14" fill="none" stroke="#8a5328" strokeWidth="7" strokeLinecap="round" />
          <g transform="translate(9 61) rotate(-90) scale(1.1)"><path d="M6 6h16c3 0 5 2 5 5v18c0 3-2 5-5 5H6c-3 0-5-2-5-5V11c0-3 2-5 5-5z" fill={red} /></g>
        </>
      ) : (
        <>
          <path fill="#dfe6f2" d="M-200 0h520v84h-520z" /><path fill="#d9b48c" d="M-200 54h520v30h-520z" /><path fill="#c79f74" d="M-200 54h520v2h-520z" />
          <ellipse cx="60" cy="68" rx="25" ry="4" fill="#11183a33" />
          <g transform="translate(29 15)">
            {drawing(item)}
            <path d="M27 24l4 6-4 6 5 5-2 7" fill="none" stroke="#11183a" strokeWidth="1.6" strokeLinejoin="round" />
          </g>
        </>
      )}
    </svg>
  );
}

export const Face = ({ name }: { name: string }) => {
  const parts = name.split(" ");
  const tint = [...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 5;
  return <span className={`face t${tint}`} aria-hidden="true">{parts[0]![0]}{parts[1]?.[0]}</span>;
};
