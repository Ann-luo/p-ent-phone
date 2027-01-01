# p-ent-phone — a local-first AI virtual phone
**4.7.5 bilingual preview**, based on 4.6.9. Simplified Chinese and English share one build and one source tree. The English UI is under continued review; some dynamic strings, preset content and secondary screens remain in Chinese. Do not treat this build as a fully verified international store release.

- In Settings, choose Interface language and independently choose AI reply language.
- Existing user text is not automatically translated. Conversation history, memories, character cards and world books remain local.
- Local functions do not require a model API. AI features use only the provider and key entered by the user; provider usage may incur costs.
- Use Emergency Recovery before replacing or clearing app data. For the standalone HTML append #rescue to the URL. Keep backups private.
- Build the single HTML with node tools/build-single-html.mjs after generating the local language catalog and rescue resources. For contributors, see docs/4.7.3-国际化复验报告.md, docs/i18n/mcp-history-4.7.4.md and docs/i18n/mcp-panel-4.7.5.md.
- The formal Android package name is unchanged; sign using the existing release certificate. The independently signed test APK uses a separate package.
- License remains CC BY-NC 4.0; see LICENSE and DISCLAIMER.md. Personal experimental project; maintenance and support are not guaranteed.
