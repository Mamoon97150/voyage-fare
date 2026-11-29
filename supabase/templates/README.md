# Email templates (15 Nov 2026, in English and French since 29 Nov)

Supabase keeps these in the dashboard: **Authentication → Emails → Templates**. Paste each file in
the matching template, with its subject. The language is the account's (`lang`, set at sign-up and
when the app is opened); without one, English.

**Confirm signup** · `confirm-signup.html`

```
{{ if .Data.lang }}{{ if eq .Data.lang "fr" }}Confirme ton e-mail{{ else }}Confirm your email{{ end }}{{ else }}Confirm your email{{ end }}
```

**Reset password** · `reset-password.html`

```
{{ if .Data.lang }}{{ if eq .Data.lang "fr" }}Choisis un nouveau mot de passe{{ else }}Choose a new password{{ end }}{{ else }}Choose a new password{{ end }}
```

**Change email address** · `change-email.html`

```
{{ if .Data.lang }}{{ if eq .Data.lang "fr" }}Confirme ton nouvel e-mail{{ else }}Confirm your new email{{ end }}{{ else }}Confirm your new email{{ end }}
```

They use Supabase's variables: `{{ .ConfirmationURL }}`, `{{ .Data.first_name }}`, `{{ .Data.lang }}`,
`{{ .NewEmail }}`.
