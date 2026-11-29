# UdhaarAI Simple Mode — UI Principles

## Audience & Context

- **Audience:** Shopkeepers, vendors, and farmers who read little, trust voice and pictures, use one cheap Android phone, and are on a slow connection.
- **Languages:** Hindi, Tamil, Bengali, Marathi, and English.
- **Default Mode:** Simple mode is the default; the current screens stay as **Advanced view**.

## User Flow (5 Screens)

1. **Language:** Five big buttons, each written in its own script; tapping one speaks its name and unlocks audio for the session.
2. **Pick your shop:** Three big picture cards (tea stall, vegetable seller, mobile repair) plus a smaller **Use my own statement** card.
3. **Your shop's health:** A traffic light with a face and one spoken sentence, then three picture cards: **Money in**, **Money out**, **Safe days**, each with a big rupee amount and a bar.
4. **Your loan offer:** One big rupee amount, the example `'Sale of Rs 100: Rs X goes to your loan, the rest is yours'` using the real skim rate, and two huge buttons: **Yes, I want it** / **Not now**.
5. **Your repayment:** A bar showing **still to pay**, the last three sales, and three preset buttons to try a customer payment.

## Persistent Chrome

- **Header:** Always shows only: **Home**, **Listen again**, **Language**, **Help**.
- **Footer:** A small **Advanced view** link sits in the footer.

## Plain Words & Skills

- All copy in Simple mode must follow [PLAIN_WORDS.md](./PLAIN_WORDS.md).
- Every screen and component in Simple mode must follow the 11 UI skills in `.agent/skills/`:
  - `voice-first`
  - `picture-word-sound`
  - `one-task-screen`
  - `rupees-you-can-see`
  - `traffic-light-not-score`
  - `big-and-forgiving`
  - `gentle-errors`
  - `local-language-first`
  - `plain-words`
  - `light-and-fast`
  - `honest-trust`
