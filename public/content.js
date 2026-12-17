/* Pip Talk lesson content.
 * kind: "st" statement (voice goes down at the end), "ex" exclamation, "wh" wh-question (down),
 *       "yn" yes/no question (voice goes UP at the end).
 * lv:   1 = ages 4-6, 2 = ages 7-9, 3 = ages 10-12.
 * feel: Voice Actor items - excited, robot, sleepy, surprised, mouse, giant.
 */
(function (root) {
  "use strict";
  const T = (id, text, emoji, kind, lv, feel) => ({ id, text, emoji, kind, lv, feel: feel || null });

  const missions = [
    { id: "hello", title: "Hello, Me!", emoji: "👋", tint: "peach", blurb: "Say hi and talk about you", items: [
      T("h1", "Hello! I am happy!", "😊", "ex", 1), T("h2", "Good morning!", "🌞", "ex", 1), T("h3", "I like red.", "🔴", "st", 1),
      T("h4", "Bye-bye! See you!", "👋", "ex", 1), T("h5", "I can jump!", "🦘", "ex", 1),
      T("h6", "Hi! How are you today?", "🙂", "wh", 2), T("h7", "I am fine, thank you!", "👍", "ex", 2), T("h8", "This is my best friend.", "🤝", "st", 2),
      T("h9", "Do you want to play with me?", "🎈", "yn", 2), T("h10", "I have a big brother.", "👦", "st", 2),
      T("h11", "Nice to meet you! Where are you from?", "🌏", "wh", 3), T("h12", "My favourite subject at school is science.", "🔬", "st", 3),
      T("h13", "Would you like to come to my party?", "🎉", "yn", 3), T("h14", "I usually walk to school with my sister.", "🚶", "st", 3)
    ]},
    { id: "animals", title: "Animal Friends", emoji: "🐶", tint: "mint", blurb: "Woof, roar and squeak", items: [
      T("a1", "I see a cat.", "🐱", "st", 1), T("a2", "The dog says woof!", "🐶", "ex", 1), T("a3", "A big, big elephant!", "🐘", "ex", 1),
      T("a4", "Is it a fish?", "🐟", "yn", 1), T("a5", "The duck is yellow.", "🦆", "st", 1),
      T("a6", "The monkey is eating a banana.", "🐒", "st", 2), T("a7", "Can a penguin fly?", "🐧", "yn", 2), T("a8", "Look! The rabbit is jumping!", "🐰", "ex", 2),
      T("a9", "What does the cow say?", "🐮", "wh", 2), T("a10", "Lions are very strong.", "🦁", "st", 2),
      T("a11", "Dolphins are clever and they love to play.", "🐬", "st", 3), T("a12", "Have you ever seen a real tiger?", "🐯", "yn", 3),
      T("a13", "Why do giraffes have such long necks?", "🦒", "wh", 3), T("a14", "Wow, that tiny ant is carrying a huge leaf!", "🐜", "ex", 3)
    ]},
    { id: "food", title: "Yummy Food", emoji: "🍓", tint: "pink", blurb: "Snacks, treats and lunch", items: [
      T("f1", "I like apples.", "🍎", "st", 1), T("f2", "Yummy, yummy cake!", "🍰", "ex", 1), T("f3", "Do you like milk?", "🥛", "yn", 1),
      T("f4", "I want rice, please.", "🍚", "st", 1), T("f5", "Hot soup!", "🍲", "ex", 1),
      T("f6", "Can I have some water, please?", "💧", "yn", 2), T("f7", "Pizza is my favourite food!", "🍕", "ex", 2), T("f8", "What do you want for lunch?", "🥪", "wh", 2),
      T("f9", "Bananas are sweet and soft.", "🍌", "st", 2), T("f10", "My mum makes the best noodles.", "🍜", "st", 2),
      T("f11", "Would you like strawberries or grapes?", "🍓", "wh", 3), T("f12", "I helped my dad cook dinner last night.", "🍳", "st", 3),
      T("f13", "This ice cream is so cold, my teeth hurt!", "🍦", "ex", 3), T("f14", "How do you make a pancake?", "🥞", "wh", 3)
    ]},
    { id: "ask", title: "Question Time", emoji: "❓", tint: "sky", blurb: "Make your voice go up or down", items: [
      T("q1", "Is it big?", "🐘", "yn", 1), T("q2", "Are you happy?", "😊", "yn", 1), T("q3", "Where is my teddy?", "🧸", "wh", 1),
      T("q4", "Can I play?", "⚽", "yn", 1), T("q5", "What is this?", "🔍", "wh", 1),
      T("q6", "Do you like ice cream?", "🍦", "yn", 2), T("q7", "What colour is the sky?", "🌤️", "wh", 2), T("q8", "Is your bag heavy?", "🎒", "yn", 2),
      T("q9", "Where do penguins live?", "🐧", "wh", 2), T("q10", "Can you swim?", "🏊", "yn", 2),
      T("q11", "Have you finished your homework yet?", "📚", "yn", 3), T("q12", "How many legs does a spider have?", "🕷️", "wh", 3),
      T("q13", "Could you help me carry this box?", "📦", "yn", 3), T("q14", "Which planet is the biggest?", "🪐", "wh", 3)
    ]},
    { id: "actor", title: "Voice Actor", emoji: "🎭", tint: "grape", blurb: "Robot, giant, sleepy… you choose!", items: [
      T("v1", "I got a puppy!", "🐶", "ex", 1, "excited"), T("v2", "I am a robot.", "🤖", "st", 1, "robot"), T("v3", "Time for bed.", "😴", "st", 1, "sleepy"),
      T("v4", "A present for me?", "🎁", "yn", 1, "surprised"), T("v5", "I am a tiny mouse.", "🐭", "st", 1, "mouse"), T("v6", "I am a big giant!", "🦶", "ex", 1, "giant"),
      T("v7", "We are going to the beach today!", "🏖️", "ex", 2, "excited"), T("v8", "Beep boop. I can clean your room.", "🤖", "st", 2, "robot"),
      T("v9", "I am so tired, I want to sleep.", "😴", "st", 2, "sleepy"), T("v10", "Is that a dinosaur in the garden?", "🦖", "yn", 2, "surprised"),
      T("v11", "Squeak! Where is my cheese?", "🧀", "wh", 2, "mouse"), T("v12", "Fee-fi-fo-fum, here I come!", "🏔️", "ex", 2, "giant"),
      T("v13", "I can't believe we won the football match!", "🏆", "ex", 3, "excited"), T("v14", "Hello, human. I am here to help you.", "🤖", "st", 3, "robot"),
      T("v15", "It is late, and the stars are coming out.", "🌙", "st", 3, "sleepy"), T("v16", "You built this whole castle by yourself?", "🏰", "yn", 3, "surprised"),
      T("v17", "Excuse me, could I please have a tiny crumb?", "🐭", "yn", 3, "mouse"), T("v18", "Who is walking across my bridge?", "🌉", "wh", 3, "giant")
    ]},
    { id: "twisters", title: "Tongue Twisters", emoji: "👅", tint: "sun", blurb: "Silly sounds, super fast", items: [
      T("t1", "Red lorry, yellow lorry.", "🚚", "st", 1), T("t2", "Big bug, big bag.", "🐞", "st", 1), T("t3", "Six sticky snakes.", "🐍", "st", 1),
      T("t4", "She sells seashells by the seashore.", "🐚", "st", 2), T("t5", "A big black bug bit a big black bear.", "🐻", "st", 2),
      T("t6", "Fresh fried fish, fresh fried fish.", "🐟", "st", 2), T("t7", "Red lorry, yellow lorry, red lorry, yellow lorry.", "🚚", "st", 2),
      T("t8", "Peter Piper picked a peck of pickled peppers.", "🌶️", "st", 3), T("t9", "How much wood would a woodchuck chuck?", "🪵", "wh", 3),
      T("t10", "Fuzzy Wuzzy was a bear. Fuzzy Wuzzy had no hair.", "🐻", "st", 3), T("t11", "I scream, you scream, we all scream for ice cream!", "🍦", "ex", 3)
    ]},
    { id: "story", title: "Story Lines", emoji: "📖", tint: "lilac", blurb: "Be the hero of the story", items: [
      T("s1", "Once upon a time…", "📖", "st", 1), T("s2", "Run, run, as fast as you can!", "🍪", "ex", 1), T("s3", "Who is there?", "🚪", "wh", 1), T("s4", "The end!", "🌈", "ex", 1),
      T("s5", "Little pig, little pig, let me come in!", "🐷", "ex", 2), T("s6", "Someone has been eating my porridge!", "🥣", "ex", 2),
      T("s7", "Mirror, mirror, on the wall.", "🪞", "st", 2), T("s8", "Grandma, what big eyes you have!", "👀", "ex", 2),
      T("s9", "The dragon opened one golden eye and smiled.", "🐉", "st", 3), T("s10", "Quick! Hide behind the tree before he sees us!", "🌳", "ex", 3),
      T("s11", "Do you promise to bring the treasure back?", "💎", "yn", 3), T("s12", "And they all lived happily ever after.", "🏰", "st", 3)
    ]}
  ];

  const feelings = {
    excited:   { label: "SUPER excited", emoji: "🤩", how: "Big voice, jumping up and down like a bouncy ball!" },
    robot:     { label: "like a robot", emoji: "🤖", how: "Flat and steady. Beep. Boop. Same. Note. Every. Word." },
    sleepy:    { label: "very sleepy", emoji: "😴", how: "Soft, slow and yawny… ahh-hmm." },
    surprised: { label: "surprised", emoji: "😲", how: "Ooh! Make your voice jump UP at the end!" },
    mouse:     { label: "like a tiny mouse", emoji: "🐭", how: "High, little, squeaky voice." },
    giant:     { label: "like a big giant", emoji: "🦶", how: "Deep, slow and BOOMING voice!" }
  };

  // Opening questions for "Chat with Pip" (used when the AI is offline, and as a hint for the AI)
  const chatTopics = [
    { id: "myday", title: "My day", emoji: "☀️", q: { 1: ["What colour do you like?", "Do you like to play outside?", "What is your favourite toy?"],
      2: ["What did you do today?", "What is your favourite game?", "Who do you like to play with?"],
      3: ["What was the best part of your day?", "What do you like to do after school?", "What are you looking forward to this week?"] } },
    { id: "animals", title: "Animals", emoji: "🐾", q: { 1: ["Do you like cats or dogs?", "What animal is big?", "What sound does a duck make?"],
      2: ["What is your favourite animal? Why?", "If you had a pet, what would it be?", "Which animal can run very fast?"],
      3: ["Which animal would you like to see in the wild?", "If you could be an animal for a day, which one would you be?", "Why do you think some animals sleep all winter?"] } },
    { id: "food", title: "Food", emoji: "🍕", q: { 1: ["Do you like apples?", "What is yummy?", "Do you like ice cream?"],
      2: ["What did you eat for breakfast?", "What is your favourite fruit?", "What food do you not like?"],
      3: ["If you could cook any meal, what would you make?", "What is a special food in your family?", "What snack would you take to a picnic?"] } },
    { id: "super", title: "Superpowers", emoji: "🦸", q: { 1: ["Can you fly like a bird?", "Are you strong?", "Do you want to be a superhero?"],
      2: ["What superpower would you like?", "What would you do if you could fly?", "What is your superhero name?"],
      3: ["If you could be invisible for a day, what would you do?", "Which superpower would help people the most?", "Would you rather fly or be super fast? Why?"] } },
    { id: "weekend", title: "Weekend fun", emoji: "🎡", q: { 1: ["Do you like the park?", "Do you like to swim?", "Do you like to sing?"],
      2: ["What do you like to do at the weekend?", "Where do you like to go with your family?", "What game do you play with friends?"],
      3: ["What was the most fun weekend you can remember?", "Would you rather go to the beach or the mountains?", "What new hobby would you like to try?"] } },
    { id: "dream", title: "When I grow up", emoji: "🚀", q: { 1: ["Do you want to be a doctor?", "Do you like rockets?", "Do you want to drive a big truck?"],
      2: ["What do you want to be when you grow up?", "Would you like to go to space?", "What job looks fun to you?"],
      3: ["What job would you love to do one day, and why?", "If you could invent something, what would it be?", "Which country would you like to visit?"] } }
  ];

  // Read Aloud passages (original texts). Questions and dialogue are included on purpose to practise intonation.
  const P = (id, title, emoji, lv, text) => ({ id, title, emoji, lv, text });
  const passages = [
    P("r1", "My Red Ball", "🔴", 1, "I have a red ball. I kick the ball. It goes up, up, up! Where is my ball? It is in the tree! My dad gets it down. Thank you, Dad!"),
    P("r2", "The Little Cat", "🐱", 1, "Look at the little cat. She is grey and soft. She likes milk. She likes to sleep in the sun. Is she happy? Yes, she is! Purr, purr, purr."),
    P("r3", "At the Beach", "🏖️", 1, "We go to the beach. The sea is blue. I make a big sandcastle. A small crab says hello! I run into the water. Splash! It is cold! I love the beach."),
    P("r4", "The Lost Kite", "🪁", 2, "On a windy Saturday, Nam and his sister flew a yellow kite in the park. It danced high above the trees. Suddenly, the string slipped out of Nam's hand! The kite flew away over the pond. “Oh no!” cried Nam. They ran and ran until they found it on a fence. A kind old man helped them get it down. “Hold on tight next time,” he said with a smile. Nam laughed. “I will!”"),
    P("r5", "Mia's Garden", "🌻", 2, "Mia planted three tiny seeds in a pot. Every morning, she gave them a little water. For six days, nothing happened. “Are they sleeping?” she asked her mum. On the seventh day, Mia saw something green. A small shoot was pushing up through the soil! Soon there were leaves, and then a tall stem. By summer, a huge sunflower was smiling at her window. “Good morning, sunflower!” Mia said."),
    P("r6", "The Rainy Day", "🌧️", 2, "Tom looked out of the window. Rain was falling everywhere. “Can we go outside?” he asked. “Not today,” said Grandpa. “But we can build a fort!” They used chairs, pillows and a big blanket. Inside the fort, they read stories with a torch. They listened to the rain tapping on the roof. “What a great day,” said Tom. “Can it rain again tomorrow?”"),
    P("r7", "The Secret Map", "🗺️", 3, "While cleaning the attic, Linh found an old wooden box. Inside was a folded map, yellow with age. A red cross was drawn next to a crooked tree, and underneath someone had written: “Look where the shadows meet at noon.” Linh's heart was racing. Could it really be treasure? She showed it to her brother, who rolled his eyes. “It's probably a joke,” he said. But at exactly twelve o'clock, the two of them stood in the garden. The shadow of the old tree and the shadow of the gate touched in one spot. They dug carefully. Their spade hit something metal. It was a small tin full of letters, written by their great-grandmother when she was eleven."),
    P("r8", "When the Lights Went Out", "🕯️", 3, "It was a stormy evening when the lights suddenly went out. The whole street became dark and silent. At first, everyone in the family was grumpy. Dad couldn't finish his work, and Mai's favourite show had stopped. Then Mum lit some candles and placed them on the table. “Shall we tell stories?” she asked. Dad told a funny story about a goat that ate his homework. Mai invented a tale about a dragon who was afraid of the dark. Everybody laughed so much that nobody noticed when the lights came back on an hour later. “Can we turn them off again?” Mai asked."),
    P("r9", "Robo the Helper", "🤖", 3, "Robo was a small kitchen robot with blue lights for eyes. He could wash plates, chop carrots and sing while he worked. One morning, he made a terrible mistake. He poured orange juice into the coffee machine! The kitchen filled with a strange, sweet smell. Robo's lights flashed red. “I am very sorry,” he beeped. The family looked at each other and then burst out laughing. “Everyone makes mistakes, Robo,” said the youngest girl. “Even robots.” From that day on, Robo always checked twice. And every Friday, the family asked him for his special orange coffee, just for fun.")
  ];

  const stickers = ["🦄", "🐬", "🦖", "🚀", "🌈", "🍩", "🐼", "🦋", "🎈", "🏆", "🐙", "🍉", "🌟", "🦁", "🎨", "🐝", "🍭", "🛸", "🐢", "🌻", "🎸", "🦉", "🍕", "👑"];

  const api = { missions, feelings, chatTopics, passages, stickers, STARS_PER_STICKER: 5 };
  root.PipContent = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
