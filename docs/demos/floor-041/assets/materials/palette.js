export const chalk = 0xffefd4, honey = 0xd49744, navy = 0x183e54, indigo = 0x204c77
export const cedar = 0xbb7948, oak = 0x955432, rope = 0xd7ac70

// Lamp glass carries a mark above the 24 colour bits. Builders pass it on like any
// colour and T.Color ignores it, so only marked parts glow, whatever their tint.
const LAMP = 1 << 24
export const lampGlass = hex => hex | LAMP
export const isLamp = color => (color & LAMP) !== 0
