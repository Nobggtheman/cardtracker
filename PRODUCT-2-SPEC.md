# CardTracker

> An inventory tracker with sell alerts and pick-your-team breaks, for card vendors who sell sports and Pokémon cards out of a local card shop.

**Partner:** Shadowdawg TCG; Darleane T, Gabriel L · **Partner's role:** owner
**Team:** Gabriel Gomez · **Course:** CMP 464/343 Product 2 · **Last updated:** December 16, 2026
**Live demo:** see Demo section

---

## 1. About the Partner

Shadowdawg TCG is a card vendor that sells both trading card games (TCG) and sports cards. They sell out of a local card shop in Texas, where I also sell as a vendor, and we work together. Their customers are collectors who come into the shop to buy singles and sealed product, and people who buy spots in breaks. They want two things: a better way to track their inventory, and to start running their own breaks.

---

## 2. Discovery Log

### Conversation #1 · November 21, 2026 · in person · with the owner of Shadowdawg TCG
- **Their goals:** Keep track of their inventory and be able to answer right away when a customer asks for a specific card. Let potential customers see which cards they have. Expand into sealed box product, and start running their own breaks without a third-party platform.
- **How the work happens today:** They don't really keep track of inventory. When a card comes in, they scan it with the eBay app and list it if it's worth enough. Everything else goes into binders and boxes. When a customer asks for a specific card, they search the binders and boxes by hand. This happens mostly with Pokémon, because there are so many sets. They don't do breaks yet.
- **Pain points** (how often · what it costs):
  - Searching binders and boxes by hand when a customer asks for a card, mostly Pokémon · a couple of times a week · 10–15 minutes per search while the customer waits
  - No record of what they own, so they can't tell what they have without looking
  - No way for customers to see their cards before coming in
  - No price tracking for TCG cards
- **Tools they use now:** the eBay app, to scan cards, check value and list them
- **What they've tried / wish existed:** I showed them the first version of CardTracker, and they liked the inventory management. They wanted a TCG price tracker, which I put in future features until I research a TCG price API. They also wanted a way for customers to view their cards.

---

## 3. Workflow Map (today)

Key: 🔴 slow · 🔁 repetitive · ❌ error-prone · 🕳️ falls through the cracks

```mermaid
flowchart TD
  subgraph In["New cards come in"]
    A["Scan card in the eBay app 🔁"] --> B{"Worth listing?"}
    B -- Yes --> C["List on eBay"]
    B -- No --> D["Put in a binder or box, not recorded 🕳️"]
  end
  subgraph Ask["Customer asks for a card"]
    E["Customer asks for a specific card"] --> F["Search binders and boxes by hand 🔴🔁<br/>(mostly Pokémon, many sets)"]
    F --> G{"Found it?"}
    G -- Yes --> H["Sell the card"]
    G -- "No / gave up" --> I["Customer leaves without an answer 🕳️"]
  end
  D -. "the only place it exists" .-> F
  J["Card value changes after it's binned"] --> K["Nobody notices; prices only checked when scanning 🕳️❌"]
```

---

## 4. Problem Statement

> **When** a customer asks for a specific card, which happens a couple of times a week and mostly for Pokémon,
> **Shadowdawg TCG struggles to** tell them right away whether they have it,
> **which costs them** 10–15 minutes of digging through binders and boxes each time while the customer waits, and the sale if they can't find it in time.
> **This happens because** they don't keep a record of what they own. Only cards worth listing get scanned on eBay, and everything else goes into binders and boxes untracked.
> **Right now they** search by hand, **but** with so many Pokémon sets it's slow, and there's no way to know what they have without looking.

**They'll know this is solved when:** a customer asks for a card and they can say whether they have it, and which binder or box it's in, on the spot, without opening a single binder.

---

## 5. Existing vs Desired Solutions

| Area | Today (existing) | Desired | Gap |
|---|---|---|---|
| Knowing what they own | No record. Only cards worth listing get scanned in the eBay app; everything else goes into binders and boxes untracked. | Every card, sports or Pokémon, logged with a photo, its set, and the binder or box it's in. | Nothing records what they own or where it is. |
| Answering "do you have this card?" | Search binders and boxes by hand, 10–15 minutes, a couple of times a week, mostly Pokémon. | Search by name, set, rarity or variant and see the binder or box on the spot. | No way to search their own stock. |
| Customers seeing their cards | Customers only find out by asking in person. | Customers browse the cards before visiting, without seeing what was paid or where cards are stored. | Nowhere for customers to look. |
| Knowing when to sell | Value is checked once, when a card is scanned in the eBay app. | An alert when a card they're holding goes up in value. | Nobody notices price changes after a card is put away. No Pokémon price source yet, so Pokémon values are entered by hand. |
| Sealed boxes | Not a focus yet; they want to expand into it. | Customers can see which boxes are in stock, with price and description. | No way to show sealed stock. |
| Breaks | They don't run breaks. | Run their own pick-your-team breaks: customers reserve a team, and they track who has paid. | No way to run and track breaks without a third-party platform. |

**Solution type:** a custom app, used alongside the eBay app they already have. No single tool they use covers inventory, a customer view, sealed boxes and breaks, and since we both sell out of the same shop, one shared system fits better than several separate ones. They'd keep using the eBay app for listing cards online.

---

## 6. Features & Benefits

| Feature (what it does) | Benefit for the partner | MVP or Later? |
|---|---|---|
| Searchable inventory for sports and Pokémon cards, with a photo and the binder or box each card is in | Answer "do you have this card?" on the spot instead of a 10–15 minute search | MVP |
| Customer view of the cards, without prices, costs or storage locations | Customers can see what they have before coming in | MVP |
| Sealed box listings with price, stock and description; what they paid stays private | Customers know which boxes are in stock as they expand into sealed product | MVP |
| Pick-your-team breaks: customers reserve a team, the shop tracks walk-ins and who paid | Run their own breaks without a third-party platform | MVP |
| Price alerts for sports cards | Sell while a card is hot instead of after | Built (extra) |
| Photos from the phone camera, shrunk before upload | Logging cards at the counter is quick, and photos load fast | Built (extra) |
| Pokémon prices and alerts | Know when Pokémon cards go up, not just sports | Later |

**MVP (4 features):**
- Searchable sports and Pokémon inventory with binder/box locations
- Customer view of the cards, with no prices or locations
- Sealed box listings
- Pick-your-team breaks with reservations and payment tracking

**Later:**
- Pokémon prices and alerts (needs a TCG price API)
- Other games, like Magic: The Gathering
- Logging which cards went to which team in a break
- Random team breaks, only after a lawyer reviews them
- Online payment
- Staff accounts
- The shop's address, phone and hours on the customer page

**Not doing:**
- Replacing the eBay app for listing cards online
- A checkout or register system

---

## 7. Tech Stack & Architecture

### Surface
- **Surface:** Web, built to work on phones
- **Why:** The vendor uses it on a phone at the counter to log and look up cards. Customers open the same site on their own phones to browse and reserve teams. Nothing needs installing from an app store.

### Stack
| Piece | Choice | Why |
|---|---|---|
| Front end / interface | React web app | One site works for the vendor and customers, on phones and computers. Photos are shrunk on the phone before uploading. |
| Back end / automation logic | Node.js + Express | Checks who is signed in and only sends each person what they may see. Runs price checks on a timer. |
| Data | PostgreSQL, with photo files on the server | Stores cards, sealed boxes, breaks, team reservations and accounts, with each shop's data kept separate. |
| Outside services / APIs | The Card API (sports card sale prices); browser push notifications | Sports card prices for alerts. Push alerts reach the vendor's phone even when the site is closed. There's no Pokémon price source yet. |
| Hosting / where it runs | My computer | It isn't online yet. It needs HTTPS hosting before customers can use it from home; HTTPS is also required for push notifications and secure sign-in. |

### Architecture
```mermaid
flowchart LR
  V["Vendor on phone<br/>add, search, manage"] --> W["Web app (React)"]
  C["Customer on phone<br/>browse, reserve a team"] --> W
  W --> S["Server (Node + Express)<br/>checks sign-in and what each person may see"]
  S --> D[("PostgreSQL<br/>cards · boxes · breaks · accounts")]
  S --> F["Photo files"]
  T["Timer, every 6 hours"] --> S
  S -- "sports card prices" --> A["The Card API"]
  S -- "price jump or team reserved" --> N["Push alert on vendor's phone"]
```

---

## 8. Solution Brief (for your partner)

**The problem we heard:** When a customer asks for a specific card, usually Pokémon, you have to dig through your binders and boxes for 10–15 minutes, a couple of times a week, because nothing keeps track of what you own or where it is.

**What we're building:** CardTracker, a website you use on your phone. You add each card with a photo and the binder or box it goes in, and then you can find any card in seconds. Your customers can also look through your cards and sealed boxes on their own phones, and reserve a team in your breaks.

**How it will help:**
- Tell a customer whether you have a card, and where it is, on the spot instead of after a 10–15 minute search.
- Customers can see what you have before they come in, without seeing what you paid or where things are stored.
- Show which sealed boxes you have in stock, and at what price.
- Run your own pick-your-team breaks: no team gets sold twice, and you always know who has paid.
- For sports cards, get an alert on your phone when a card's value jumps.

**What you'll need to do:**
- Add your cards once (a photo, the name, the set, and the binder or box it's in), then add new cards as they come in.
- Add your sealed boxes and set their prices.
- Set up breaks, and mark teams as paid when customers pay you at the shop.

**What it won't do (yet):**
- No Pokémon prices or alerts yet. You type in Pokémon values yourself.
- Only sports and Pokémon cards, not other games like Magic.
- Cards are added one at a time; there's no bulk import.
- Customers can't pay online; they pay you at the shop.
- No random team breaks.
- It isn't online yet, so for now it only works on the same Wi-Fi as my computer, while my computer is running.

---

## 9. Demo

These screenshots come from a demo shop with made-up cards, prices and customers, not Shadowdawg's real inventory. The app isn't online yet, so there's no live link.

| Find a card on the spot | Add a Pokémon card | Customer browses cards |
|---|---|---|
| <img src="docs/screenshots/01-find-a-card.png" width="250" alt="Searching for charizard shows the card and the binder it's in"> | <img src="docs/screenshots/02-add-a-pokemon-card.png" width="250" alt="The add card form with Pokémon fields"> | <img src="docs/screenshots/03-customer-browses-cards.png" width="250" alt="A customer browsing cards with no prices"> |
| Searching "charizard" shows the card and that it's in Binder P3. | The Sports / Pokémon switch shows the right fields for each kind of card. | Customers see photos and card details, with no prices or locations. |

| Customer sees sealed boxes | Customer reserves a team | Shop runs a break |
|---|---|---|
| <img src="docs/screenshots/04-customer-sees-sealed-boxes.png" width="250" alt="Sealed boxes with price and stock"> | <img src="docs/screenshots/05-customer-reserves-a-team.png" width="250" alt="A customer's reserved team in a break"> | <img src="docs/screenshots/06-shop-runs-a-break.png" width="250" alt="The shop's break screen with teams, walk-ins and payments"> |
| Boxes show price and stock, with sold-out boxes marked. | The customer's team is marked "Yours · pay at the shop"; taken teams can't be reserved. | The shop sees every team, who has it, and who has paid. |

---

## 10. Partner Feedback

**Date and format:** December 15, 2026 · Discord call

**What worked:** They liked that CardTracker works on a phone. In the first demo I had only shown it on a computer.

**What didn't / was confusing:** Customers have to switch between vendors by hand to see each one's cards. They'd rather customers saw every vendor's products on one page, with each item labeled by vendor. They thought switching back and forth could annoy people. Also, in a break, every team starts at one price, and custom team prices can only be set after the break is created. They'd want to set each team's price before creating it.

**What they'd want next:**
- TCG price tracking, starting with Pokémon
- One page that shows every vendor's products, labeled by vendor
- Custom team prices while setting up a break

---
