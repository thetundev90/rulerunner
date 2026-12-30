// What the iPhone app sells. Apple holds the real prices. Each id is a product in App Store Connect: the bundle id, a dot, then this id.
window.SHOP = {
  help: { one: 'second chance', many: 'second chances', start: 3 },   // start: how many a new player has
  plus: 'free with Plus',
  items: [
    { id: 'plus', once: true, name: 'Rule Runner Plus', note: 'One time. No banner or full-screen ads, a free second chance every run, and two exclusive outfits.' },
    { id: 'five', give: 5, name: '5 second chances', note: 'Lost your last life? Get up and keep running with all three back. Once per run.' },
    { id: 'twenty', give: 20, name: '20 second chances', note: 'The same, for longer.' },
    { id: 'stamps', stamps: 500, name: '500 gold stamps', note: 'For outfits. You also collect them as you run.' }
  ]
};
