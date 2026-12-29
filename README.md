# Glitnir: RPG Tools for SillyTavern

Fifth edition rules under your roleplay. The model tells the story, and
[Glitnir](https://glitnir.tapestria.quest/) rolls the dice, does the arithmetic, runs the fights and
remembers the characters between chats.

- **Rules and dice:** the model looks up SRD 5.2 rules and rolls any dice.
- **Campaigns:** characters from level 1 to 20, items, monsters, NPCs and fights on a map, saved to
  your account. A campaign goes on in another chat, and in other apps that Glitnir works with.

## Requirements

- SillyTavern 1.20.0 or newer. No server plugin is needed.
- A **Chat Completion** API and a model that supports function calling.
- A free [Tapestria](https://tapestria.quest) account, for your Glitnir key.

## Install

1. In SillyTavern, open **Extensions > Install extension** and paste
   `https://github.com/tapestria/SillyTavern-Glitnir`.
2. Open [your Glitnir keys](https://mcp.tapestria.quest/f/keys), sign in, make a key named SillyTavern
   and copy it. It is shown only once.
3. In the Extensions panel, open **Glitnir: RPG Tools**, press **Glitnir Key** and add your key.
   The panel then says **Connected to Glitnir**.

   ![The panel of the extension, connected to Glitnir](panel.png)

4. In **AI Response Configuration**, turn on **Enable function calling** and set **Tool Call Recurse
   Limit** to 10 or higher. With less, a turn in a fight can stop halfway.

   With OpenAI's `gpt-6-sol`, which SillyTavern starts with, and `gpt-6-luna`, also set **Reasoning
   Effort** to **Minimum**. SillyTavern gives them no tools otherwise.

## Play

Ask for it in the chat:

```
Start a solo fifth edition adventure for me. I'm a level 1 dwarf cleric, and you pick the rest.
```

```
What does Fireball do if I cast it with a level 5 slot? Roll its damage.
```

If the model decides a roll by itself, say "Use Glitnir for that roll."

To try the connection without a model, send this in the chat:

```
/tools-invoke parameters={"dice":"2d6+3"} glitnir_roll_dice | /echo
```

## Settings

| Setting | What it does |
| --- | --- |
| **Enabled** | Gives the model the tools |
| **Tools** | **All tools**, or only **Rules and dice** |
| **Glitnir Key** | Opens SillyTavern's key manager |
| **Connect** | Reads the list of tools again |

**Tokens:** the definitions of the tools go to your model with every message and count as prompt
tokens. All of them are about 41,000 characters, which is some 10,000 tokens. **Rules and dice** is
about 2,500 characters.

The model runs Glitnir's tools without asking you, except to delete a campaign or remove homebrew or
an NPC: then SillyTavern asks first.

## What is sent, and where

SillyTavern's own server sends each tool call to `mcp.tapestria.quest`, with your key and what the
model wrote into the call, such as a character's name or the notes of a scene. Your chat, your
character cards and your API keys are not sent. Nothing is sent before you save a key. After that,
the extension also asks for the list of tools when SillyTavern starts, and for the list of your
campaigns, to see whether the key works. It doesn't keep or show that list.

The key stays in SillyTavern's key manager. The extension can't read it, and **Clean extension data**
doesn't remove it: delete it in the key manager. Whoever has your key can play, change and delete
your campaigns. You can revoke it on [the page for keys](https://mcp.tapestria.quest/f/keys). The
[privacy policy](https://glitnir.tapestria.quest/privacy/) says what Glitnir keeps.

This extension is made by [Tapestria](https://tapestria.quest), which also runs Glitnir.

## Something is wrong?

- **"Glitnir did not accept the key."** The key is wrong or was revoked. Make a new
  one on [the page for keys](https://mcp.tapestria.quest/f/keys). Rules and dice work with any key.
- **The model never uses the tools.** Read the line below the status in the panel. It names the
  setting that is missing. If **Enable function calling** is on already, SillyTavern offers no tools to
  the chosen model: take another one, or see step 4 under Install.
- Anything else: [open an issue](https://github.com/tapestria/SillyTavern-Glitnir/issues) or write to
  support@tapestria.quest.

## Development

There is nothing to build. `npm test` runs the tests and needs no packages.

To use a server of your own, set `extension_settings.glitnir.url` in SillyTavern's `settings.json` and
save a key for its host.

Glitnir uses material from the System Reference Document 5.2 by Wizards of the Coast LLC, under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/legalcode). It is not affiliated with or
endorsed by Wizards of the Coast.

## License

AGPL-3.0-or-later. See [LICENSE](LICENSE).
