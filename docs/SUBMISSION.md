# Devpost submission

**Deadline: Monday 11 January 2027, 8:00 am Pacific (5:00 pm in Lagos).**

## Still to do, by you

- [ ] Publish the three sites and get `Result: PASS` ([DEPLOY.md](DEPLOY.md))
- [ ] Try the assistant and the desk with a real AI key
- [ ] Push the code to a public GitHub repository
- [ ] Record the video in your own voice, under 2 minutes, public on YouTube, no music
- [ ] Retake the screenshots on the live site, so they show real addresses
- [ ] Add the site to the official list with a pull request (row below)
- [ ] Submit on Devpost, with the desk's address as the public URL

## Tagline

Set the terms before another website's agents get your message.

## Description

**The problem**

On the open agentic web, one site's assistant can pass your request to another site's agents, which then run in your browser. Consent is what makes that acceptable. But look at what the standard consent card shows: a name, a host and the first 140 characters of your message. The partner gets all of it. If the partner's network lists a plain web address as a tool, the runtime calls that third site with no card at all. And you can only say yes or no.

Good tools already check whether a *site* looks trustworthy. We worked on the other half: what *you* agree to, and whether it was kept.

**What it does**

Countersign turns consent into a contract you can mark up. Before anything is contacted, it asks to read the partner's public files. Then it shows who is asking, what its agents may do, which other sites they contact, and your message in full. You black out words, strike lines and sign. What you struck is removed from the copy of the network that runs. What you blacked out is gone from the text. Afterwards, a receipt sets what you agreed next to what happened.

Try the demo twice. Ask a caterer for a price with your $1,200 budget in the message, and it suggests a $1,160 dinner. Black out the budget, and the same caterer suggests an $800 one. That is why consent needs a pen as well as a button.

**How we built it**

TypeScript with no runtime dependencies, on the challenge's reference runtime, which we did not change. The library hands the runtime a reviewed, fingerprinted and narrowed copy of the partner's files, and refuses any request to an origin you didn't sign for. The demo spans three real origins and works without an AI key.

**For other builders**

Any site on the reference runtime can add it with one script tag. Our tests do that to the challenge's own guesthouse example. Other sites' agents can also call Countersign to check a message for private details or to review a network's files.

**What we learned**

A consent screen that reads the partner's files has to contact the partner to do it, so there are two questions: may I look, and may I send. We also found that an address can hide behind a file's shorthand, so files must be filled in before they are reviewed.

**What's next**

Signed terms that a partner can acknowledge, and a short format for terms so any runtime can enforce them.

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
|https://YOUR-DESK/|Countersign| Set the terms before another site's agents get your message: black out what they don't need, strike lines you don't agree to, sign, and get a receipt of what was agreed next to what happened. Adds to any reference-runtime site with one script tag. Demo needs no key. Callable by peers: its bridge checks messages for private details and reviews network files.| Cipher | [Link](https://YOUR-DESK/countersign_desk.network.json) |
```
