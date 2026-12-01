import type { CustomerArtDef, CustomerTypeDef } from '../../engine/core/types';

export const customerArt: CustomerArtDef = {
  body: 'cust_body',
  head: 'cust_head',
  faces: { waiting: 'face_waiting', happy: 'face_happy', neutral: 'face_neutral', angry: 'face_angry', shocked: 'face_shocked' },
  width: 360,
  height: 440,
};

export const customers: CustomerTypeDef[] = [
  {
    id: 'pensionato', nameKey: 'customer.pensionato', patienceMul: 1.25, tipMul: 1.2,
    recipeWeights: { caffe: 3, ristretto: 2, macchiato: 2, cappuccino: 1, lungo: 1, americano: 0.5, marocchino: 0.5, orzo: 2, corretto: 2 },
    look: { skin: 0xf2c9a5, hair: 0xd9d4cc, outfit: 0x8a9a6b, parts: [
      { art: 'hair_sides', tint: 'hair' }, { art: 'acc_mustache', tint: 'hair' }, { art: 'acc_coppola' },
    ] },
  },
  {
    id: 'impiegato', nameKey: 'customer.impiegato', patienceMul: 0.75, tipMul: 1.0,
    recipeWeights: { caffe: 4, ristretto: 2, macchiato: 2, lungo: 1, americano: 1, cappuccino: 0.5, marocchino: 0.5, corretto: 1, shakerato: 1 },
    look: { skin: 0xe0ac84, hair: 0x3b2a22, outfit: 0x5d6f8c, parts: [
      { art: 'hair_short', tint: 'hair' }, { art: 'acc_tie' },
    ] },
  },
  {
    id: 'studentessa', nameKey: 'customer.studentessa', patienceMul: 1.0, tipMul: 0.8,
    recipeWeights: { cappuccino: 3, marocchino: 2, macchiato: 2, caffe: 1, americano: 1, lungo: 0.5, cornetto_cioccolato: 2, latte_macchiato: 3, spremuta: 2, shakerato: 2 },
    look: { skin: 0xc68a63, hair: 0x2a1c16, outfit: 0xd9643a, parts: [
      { art: 'hair_long', tint: 'hair' }, { art: 'acc_glasses' },
    ] },
  },
  {
    id: 'turista', nameKey: 'customer.turista', patienceMul: 1.1, tipMul: 1.5,
    recipeWeights: { cappuccino: 4, americano: 3, caffe: 1, macchiato: 1, marocchino: 1, lungo: 1, cornetto_crema: 2, latte_macchiato: 3, spremuta: 2 },
    look: { skin: 0xf5d3bd, hair: 0xe8b04a, outfit: 0x6aa6b8, parts: [
      { art: 'hair_short', tint: 'hair' }, { art: 'acc_cap', tint: 'outfit' }, { art: 'acc_camera' },
    ] },
  },
  {
    id: 'signora', nameKey: 'customer.signora', patienceMul: 1.0, tipMul: 1.1,
    recipeWeights: { macchiato: 3, caffe: 2, cappuccino: 2, lungo: 2, marocchino: 1, ristretto: 1, cornetto_marmellata: 2, orzo: 2, spremuta: 2 },
    look: { skin: 0x8d5a3e, hair: 0x5a4a44, outfit: 0x9b6aa8, parts: [
      { art: 'hair_bun', tint: 'hair' }, { art: 'acc_scarf' },
    ] },
  },
];
