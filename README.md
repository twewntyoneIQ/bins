# Bins 1.0

Open **index.html** in your usual desktop browser. No installation or account is needed for this mode. Keep the project files together. The name is temporary.

**Sign in with Google** opens [shared Bins](https://bins-rounds-liogrl9.perspectivespacela.chatgpt.site/) in a new tab. If asked to log in, choose **Continue with ChatGPT**, then **Continue with Google** with an authorized Gmail account. If the account picker shows the wrong address, choose **Use another account**. Local changes stay on this device.

The local launcher remembers your choice on this browser. Shared Bins reuses your active session until it expires or you sign out. To open your local copy directly, append `#local` to the local URL. In local Settings, uncheck **Open shared Bins automatically** to stay in local mode on future launches.

- Choose **Try five sample customers** to practice. These records are temporary. Exit practice or reload to return to the real list.
- Choose **Add customer**, enter a name and set the total dollar amounts for Thursday and Friday. Leave a day blank for no visit. Enter 0 for a free visit. Enter any opening balance in **Already owed ($)**.
- For the customer with two bins one Thursday and three the next, turn on **Alternate Thursdays**. Check the two dates and use **Swap prices** if needed. A $2 and $3 pattern with $3 every Friday gives $5 and $6 weekly totals.
- For the customer paying $1 for all bins each way, enter 1 for each day and check **Same price for any number of bins**. For an existing customer, select their name and **Edit** to set this. For a Friday-only customer leave Thursday blank.
- In **More options**, enable **Already in** for a customer who often brings their own bins in. Tap that shortcut or **Skip** to log a zero charge. Each action applies to the selected direction only.
- Drag handles in **Customers** to set walking order. Tap a name for history, payments, editing or archiving.

## During the round

Thursday opens to Take out and Friday to Bring in. Other days open to Balances. The top date controls the service date. Switching modes keeps that date. Use the next-day shortcut beneath the outgoing list to open tomorrow’s returns.

For a flat-rate stop, tap **Yes** to log the usual charge or **No** to skip it for $0. Tap **Charge more** to enter a higher total for that visit. After tapping Yes, you can also raise the total with the pencil. Tap **Undo** to reopen a stop.

For a free stop, tap **Yes** to mark the visit complete or **No** to skip it. Both choices record $0. Use **Undo** to change your answer.

For per-bin stops, tap **0, 1, 2, 3, 4 or 5** to log how many bins you moved. The usual count is highlighted in blue. **0** logs zero bins at no charge. Tap the pencil beside a price for a different count or a custom one-time charge. Skip and Already in record no charge.

For a usual whole-dollar price, each bin you tap costs $1. Earlier per-bin customers keep their configured rates. **Complete all** uses scheduled amounts for untouched stops and asks for confirmation. A manual count or override affects only that visit. Friday keeps its own scheduled price.

In **History**, tap any calendar day to log work on that date. Thursday opens Take out and Friday opens Bring in. Switch directions or choose **Quick job** as needed. The list shows completed stops and the day's entries. Tap **History** to go back to the calendar. The calendar estimates missed stops using the current active list and schedule settings.

**Quick job** records an extra visit. Choosing a return tomorrow adds that person to the next day's Bring in list just once. The entered amount covers this visit. The return costs $1 per bin when completed. A name is needed for an unpaid balance or a planned return.

## Balances and backup

Tap **Pay** and choose **Cash** or **Venmo** to record the full balance. Edit the amount for a partial payment or credit. If they overpay, check **Keep the change as a tip** to count the extra as a tip instead of future credit. Tips are included once in payments received and the 50% split. No money moves through the app.

Tap the amount or pencil on **Balances** or **Customers** to edit what someone owes. Choose **Set to $0** to clear the balance or **Customer has credit** to enter credit. The correction appears separately in history and CSV, can be undone, and does not add to receipts or service charges. Two-month reminders are based on the latest payment or the first charge if no payment has been recorded. Balances always show current amounts.

In local mode the records are in this browser profile on this computer. Moving the files, changing browsers, private browsing or clearing site data can make local records unavailable. Keep a private backup via **… → Download backup**. Restore JSON through the same menu. Restore replaces the current list and ledger. CSV is for Excel, not for restoring. Local mode has no sign-in. Anyone with access to the browser profile can open the records.

## Phones and iPads

On a phone or in a narrow iPad window, tap a number below the customer's name. In a wider window the choices are beside each name. Navigation moves to the left on a wide tablet. You can rotate the device without closing the form or changing the selected date.

The computer's local preview address (127.0.0.1) works only on that computer. To use the same records on your other devices, use shared mode below. Once configured, open the shared HTTPS address on each device. To keep the app on your iPhone or iPad home screen, use **Share → Add to Home Screen** in Safari. Sign in from the home screen icon if prompted.

## Optional shared mode

This project has not been deployed. Opening index.html directly on two devices creates independent lists. A shared server and a reachable HTTPS address are needed for phone and iPad access away from home.

The server uses Node.js 24 or later with built-in SQLite, with no third-party packages. Test with `node test.mjs` from this folder. Tests use fictional records in memory.

To run privately on a computer with Node installed, set **BINS_KEY** in the server environment to a long random secret of at least 24 characters and keep it in a password manager. Set **BINS_DB** to a private, persistent location outside any synced folders for the SQLite file. Run `node start.mjs`. The server listens on http://127.0.0.1:8787 on that computer. Sign in with the key.

For access from other devices, put the loopback server behind a private HTTPS reverse proxy and set **BINS_ORIGIN** to its exact HTTPS origin without a trailing slash before starting. The server needs persistent disk. A static file host alone cannot provide shared records. Serve the app through the server at the root of the origin. Keep the server key and database out of the web directory. Save a local JSON backup before moving to shared mode, then restore it once into the new empty account. Use that shared address on both devices and add it to the home screen.

Shared mode refreshes on focus and about every 15 seconds when no form is open. Stale edits are rejected. Reload and re-enter the change if another device saved first. Sessions last up to 30 days or until server restart. Use Settings to sign out. The server stores a single shared ledger for the owner. Back up the database regularly.

