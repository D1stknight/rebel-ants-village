// What Ant-Thony starts by Sherwood's campfire (Miguel, Dec 25: "anthony should spark a conversation and also sit by the
// fire"): short conversations, written here and nowhere else, so his voice may say his own lines (api/anthony-talk kind
// 'fire' signs them). Who speaks: a Ant-Thony, g a visiting Sherwood Rebel, c the Captain, k the Keeper, m the player's own
// Sherwood Rebel; a third word = what the speaker does (laugh, clap). His rules hold here too: no casino words, and he never
// says what anything is worth.
export const FIRE_TALKS = [
  { id: 'dad', dad: true, l: [['a', "Dad! You came out to the fire. Sit down, sit down. I warmed up the good log for you."], ['c', 'That is his father? The one who made all this?'], ['a', "He made the forest, the castle and me. In that order. I try not to take it personally.", 'laugh'], ['k', 'You have a kind face, Knight. Tell your boy he talks a lot.'], ['a', "He knows. He gave me the microphone."]] },
  { id: 'camping', l: [['a', "So this is the famous campfire. No walls, no roof, no manager. I love this club already."], ['c', 'This is a secret outlaw camp, Ant-Thony.'], ['a', "Secret? Captain, you have a fire, a banner and a twelve foot owl.", 'laugh'], ['k', 'The owl was here first.'], ['a', "See? That's what the owl told me too."]] },
  { id: 'sheriff', l: [['a', "Alright, circle up. Who here has been chased by the Sheriff this week?"], ['c', 'Twice. Before breakfast.'], ['a', "Before breakfast! Captain, some people just jog.", 'laugh'], ['k', 'He nearly caught you on the bridge.'], ['c', 'Nearly is my favourite word.']] },
  { id: 'keeper', l: [['a', "Keeper, honest question. How old is that beard?"], ['k', 'It remembers the first oak.'], ['a', "The first oak! I've got jokes older than that and nobody lets me retire them."], ['c', 'Please retire them.'], ['a', "Tough forest. Tough forest.", 'laugh']] },
  { id: 'story', l: [['a', "You know what a fire needs? A story. Keeper, you're up."], ['k', 'Once, a small ant shared his last sugar cube with a stranger.'], ['a', "And the stranger was a king in disguise?"], ['k', 'No. He was just hungry. That is the whole story.'], ['a', "Huh. That one's going to follow me home."]] },
  { id: 'heist', l: [['a', "Hey, hypothetically. If somebody wanted the Sheriff's gold back, who would they talk to?"], ['c', 'Hypothetically? Me. Right here. By this fire.'], ['a', "And hypothetically there are twenty steps, a vault, and a feast at the end?"], ['c', 'You talk too loud for a hypothetical ant.'], ['a', "It's the microphone. I don't even have it on me.", 'laugh']] },
  { id: 'visitor', l: [['a', "New face at the fire! What's your name, friend, and what did the Sheriff do to you?"], ['g', 'He took my acorn.'], ['a', "Your acorn. Alright. We ride at dawn.", 'laugh'], ['g', 'Really?'], ['a', "No, I'm terrified of horses. But I'll be angry with you from right here."]] },
  { id: 'far', l: [['a', "You walked all the way through the dark for this fire?"], ['g', 'I heard laughing.'], ['a', "Laughing? At my jokes? Say that again, louder, so the Captain hears."], ['c', 'They were laughing at the owl.'], ['a', "I'm counting it anyway.", 'laugh']] },
  { id: 'gift', l: [['a', "Okay, everybody share one good thing from today. I'll start. Nobody booed."], ['g', 'I found a sugar cube by the river.'], ['k', 'The fireflies came back early.'], ['a', "See, that's a good day. That's a really good day.", 'clap']] },
  { id: 'myrebel', l: [['a', "And look who's here! My favourite little outlaw. You eating okay?"], ['m', 'I could eat.', 'laugh'], ['a', "You could always eat. I've seen you look at that log."], ['m', 'It looked like sugar.'], ['a', "Everything looks like sugar when you're this size.", 'laugh']] },
  { id: 'brave', l: [['a', "Real talk, little one. What's the bravest thing you ever did?"], ['m', 'I walked through the glowing door.'], ['a', "Didn't even know what was on the other side, huh?"], ['m', 'I heard there was a fire.'], ['a', "That's the best reason I ever heard. Move over, I'm staying."]] },
  { id: 'snore', l: [['a', "Who was snoring in the leaf tent last night? The whole forest heard it."], ['m', 'It was the owl.'], ['a', "The owl says it was you."], ['m', 'Then the owl was awake. Suspicious.', 'laugh'], ['a', "Outlawyer. We've got ourselves an outlawyer.", 'laugh']] },
  { id: 'stars', l: [['a', "I play a lot of rooms. None of them have a ceiling like this one."], ['k', 'We do not have a ceiling.'], ['a', "Exactly. That's a lot of stars, Keeper."], ['k', 'One for every ant who came home.'], ['a', "...Okay. Nobody look at me for a second."]] },
  { id: 'quiet', l: [['a', "I'm going to try something new. I'm going to sit here and not talk."], ['c', 'I give it five seconds.'], ['a', "Five? That hurts. I can easily do... how long was that?"], ['c', 'Three.'], ['a', "New personal best!", 'laugh']] }
];
const has = (t, who) => t.l.every(([w]) => w === 'a' || who.includes(w));
// one that everyone needed for is here for, not one of `not` (the last ones); his dad's once a day comes first
export function pickFireTalk(who, not = [], dad = false, rnd = Math.random) {
  const may = FIRE_TALKS.filter((t) => has(t, who) && !not.includes(t.id)), d = dad && may.find((t) => t.dad); if (d) return d;
  const rest = may.filter((t) => !t.dad), extra = rest.filter((t) => t.l.some(([w]) => w === 'g' || w === 'm')); // (a visitor or the player's Rebel at the fire: more often one with them in it)
  const from = extra.length && rnd() < .65 ? extra : rest; return from[Math.floor(rnd() * from.length)] || null;
}
