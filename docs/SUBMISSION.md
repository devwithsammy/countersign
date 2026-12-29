# Devpost submission

**Deadline: Monday 11 January 2027, 8:00 am Pacific (5:00 pm in Lagos).**

## Still to do, by you

- [ ] Run `npm run deploy`, then get `Result: PASS` on the live sites ([DEPLOY.md](DEPLOY.md))
- [ ] Try the assistant and the desk with a real AI key
- [ ] Push the code to a public GitHub repository
- [ ] Record the video in your own voice, under 2 minutes, public on YouTube, no music
- [ ] Add the site to the official list with a pull request (row below)
- [ ] Submit on Devpost, with the desk's address as the public URL

## Tagline

Approve one site and its agents can quietly contact another. Strike that line and they can't.

## Project story

### Inspiration

The Open Agentic Web spec treats trust and consent as first-class requirements: a site must ask you before its agents contact another site. I wanted to see what you actually agree to when you press Allow.

So I read the reference runtime, and found three gaps:

- **The hidden third site.** A partner's network file can list a plain web address as a tool. The runtime calls it with no consent card at all. You approve one site, and its agents can quietly contact another.
- **The cut-off message.** The card shows the first 140 characters of your request. The partner gets all of it.
- **All or nothing.** You can say yes or no. You can't say "yes to the quote, no to the rest".

### What it does

**Countersign turns consent into a contract you can mark up.** Before anything is contacted, it asks to read the partner's public files. Then it shows who is asking, every site its agents would contact, and your full message.

1. **Black out** words you don't want to share.
2. **Strike** any line you don't agree to, including that third site.
3. **Sign.** The partner's agents run in your browser, held to your terms.
4. **Check the receipt.** What you agreed sits next to what happened.

Try the demo twice. Ask Saltbox Kitchen, a made-up caterer, to price dinner for 40 with your $1,200 budget in the message, and it suggests a **$1,160** dinner. Black out the budget, and the same caterer suggests one for **$800**. Strike the third site, and it gets no request, which you can confirm in your browser's network panel.

The demo needs no AI key. The model's wording is scripted and labelled as practice. The three sites, prices, blocking and receipts are real.

### How I built it

Countersign is a TypeScript library with no dependencies, on the challenge's reference runtime, which I did not change. Everything runs in the browser.

- **What you read is what runs.** The partner's files are read once and fingerprinted with SHA-256. The runtime gets that reviewed copy, so a site can't show one file and run another.
- **Struck means absent.** A struck line is removed from the copy of the network that runs, so the partner's agents are never offered it.
- **A second check on the way out.** While a partner runs, page requests to any site you didn't sign for are refused and written on the receipt.
- **Fixed rules, not a model,** review the files, so a partner's text can't talk its way past them.

The demo is three static sites on three separate origins. Any site on the reference runtime can add Countersign by hosting one file and adding one line:

```html
<script type="module" src="countersign.js" data-countersign></script>
```

The tests do this to the challenge's own guesthouse example. Other sites' agents can also call Countersign to check a message for private details or review a network's files.

### Challenges I ran into

- **Consent has a chicken-and-egg problem.** To show you a partner's terms, the page must contact the partner. I split it into two questions: "may I read their files?" and "may I send your message?"
- **Addresses can hide.** A network file can write an address as `"{x}"` and define it elsewhere. Countersign fills in the file the way the runtime does before reviewing it.
- **Relative addresses point back at you.** `/api/something` in a partner's file goes to the site *you* are on, not theirs. Those lines start struck out.
- **Holding the runtime to the terms without editing it.** I had to wrap its consent question, its partner loading and the page's requests, and fail closed when anything was unclear.

### What I learned

Consent isn't a button. It needs the whole message, every destination, a way to say "yes, but", and proof afterwards. I also learned that what you tell an agent changes what you get back: one number in a message moved the suggestion by $360.

### Limits

Countersign controls requests made from your page. It can't see what a partner does on its own servers, and it can't prove who runs a site. Private details are found by patterns, which can miss some, so you can also black out any words you select.

### What's next

A small shared format for signed terms, so any runtime can enforce them and a partner can acknowledge them.

## Video script (about 1 min 45 s)

Record the live desk in a browser, in your own voice. Clear the receipts first.

| Time | Show | Say |
| --- | --- | --- |
| 0:00 | The desk | "On the agentic web, my assistant can hand my message to another website's agents. This is what I get asked today." |
| 0:08 | Scroll to the usual card | "A name, and the first 140 characters. It doesn't show my budget and phone number, which get sent too. And it doesn't say this caterer's agents also contact a third site." |
| 0:25 | Back to the top. Press **Show me their terms** | "I'm Cipher, and this is Countersign. Nothing has been contacted until now, and this reads only their public files." |
| 0:35 | The sheet. Point at the Crumbtrail line | "Here's who they are, what their agents may do, and that third site." |
| 0:45 | Press **Countersign and send** with no changes | "First I'll sign it as it is. They saw my budget of twelve hundred, and suggest a dinner for eleven sixty." |
| 1:00 | **Ask again**, **Show me their terms**. Black out the budget and phone, strike Crumbtrail | "Again. This time I black out my budget and my number, and strike the third site." |
| 1:15 | Sign. Show the answer and the pink receipt | "Same caterer, eight hundred. The receipt shows what I agreed next to what happened. The third site was never contacted." |
| 1:28 | The install section | "It's one script tag for any site on the challenge's runtime. We tested it on their own example, without changing the runtime." |
| 1:38 | The desk | "Agents can ask. You set the terms." |

## Row for the official list

Add to `docs/agentic_websites.md` in the agentic-web repository, with your live address:

```text
|https://countersign-demo-1.vercel.app/|Countersign| Set the terms before another site's agents get your message: black out what they don't need, strike lines you don't agree to, sign, and get a receipt of what was agreed next to what happened. Adds to any reference-runtime site with one script tag. Demo needs no key. Callable by peers: its bridge checks messages for private details and reviews network files.| Cipher | [Link](https://countersign-demo-1.vercel.app/countersign_desk.network.json) |
```
