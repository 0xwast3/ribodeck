// every word the 3D figure and the footer show; the drawings carry their own captions in the page
export const TXT = {
  // callouts, in camera order: six stations, then two parts named only in the wide views (≤ 16 chars)
  parts: [
    { name: 'Nucleus' }, { name: 'Polysome' }, { name: 'Ribosome 03' }, { name: 'Rough ER' },
    { name: 'Golgi stack' }, { name: 'Mitochondrion' }, { name: 'Membrane' }, { name: 'Feed pump' }
  ],
  // footer status line
  status: {
    rest: (T) => `AT REST · one cell in the glass · ${T.toFixed(1)} °C`,
    asm: (n, all, T) => `ASSEMBLY · ${n} of ${all} parts seated · heater ${T.toFixed(1)} °C`
  },
  // what the cell is doing, keyed to its own story clock (33 units a loop)
  events: [
    [0, 'NUCLEUS · the envelope opens its pores'],
    [2.5, 'NUCLEUS · the nucleolus swells by a fifth'],
    [4, 'NUCLEUS · a strand of mRNA leaves by pore 07'],
    [4.45, 'NUCLEUS · four strands out, all headed for the ribosomes'],
    [6.2, 'POLYSOME · six ribosomes dock on one message'],
    [7, 'POLYSOME · amino acids arrive on their tRNA'],
    [9, 'RIBOSOME 03 · filling from the A site, one step at a time'],
    [11.4, 'RIBOSOME 03 · full, it swells and stalls'],
    [12.35, 'RIBOSOME 03 · the finished chain leaves the exit tunnel'],
    [13, 'POLYSOME · a wave runs down the strand, five chains out'],
    [15.5, 'ROUGH ER · the cisterna fills with new chains'],
    [18.3, 'ROUGH ER · calcium goes out through the channels'],
    [20, 'ROUGH ER · a vesicle buds off toward the Golgi'],
    [21.2, 'GOLGI · the vesicle fuses with the cis face'],
    [23.6, 'GOLGI · the trans face swells with cargo'],
    [24.3, 'GOLGI · a carrier leaves for the membrane'],
    [25, 'MITOCHONDRION · the cristae charge up'],
    [26.8, 'MITOCHONDRION · a burst of ATP'],
    [27.2, 'MEMBRANE · the carrier docks under the glass'],
    [28.2, 'MEMBRANE · it fuses and lets the cargo out'],
    [29, 'REST · every part settles back']
  ]
};
