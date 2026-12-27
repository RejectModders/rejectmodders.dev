# Security

## Report a problem

Please report security problems privately, not in a public issue:

- Email **liam@rejectmodders.dev**, or
- use **Report a vulnerability** on the repository's Security tab, when it is offered.

Say what you found, how to reproduce it, and what someone could do with it. I aim to answer within a few days, and I will tell you when it is fixed. If you would like credit, say how you want to be named.

The same contact is published in [security.txt](https://rejectmodders.dev/.well-known/security.txt).

## What is covered

The code in this repository and the site at rejectmodders.dev. Only the latest release gets fixes.

Of most interest: the owner's admin sign in and photo uploads, anything that lets one visitor affect another, a way past the content security policy, and leaks of private data or server settings.

## Please do not

- run denial of service or password guessing attacks against the live site (test a local copy instead),
- access, change or delete data that is not yours,
- test other people's services that the site links to.

## Not a problem by itself

The lock screen has no password, the kernel panic is a joke, and the hidden entries to the admin sign in are only for fun: the password is what protects it. Window positions are set by the site's own scripts, which the policy allows; `style-src` blocks every style attribute and style element in the page itself.
