# Application agent secrets (configure in GitHub; never commit values)

Open Settings -> Secrets and variables -> Actions -> New repository secret.

Required profile secrets:
- APPLICANT_NAME
- APPLICANT_EMAIL
- APPLICANT_PHONE

Optional profile secrets (add only when you want the value included):
- APPLICANT_LOCATION
- CURRENT_COMPANY
- LINKEDIN_URL
- PORTFOLIO_URL
- OTHER_WEBSITE

Resume secrets:
- RESUME_B64_PART1
- RESUME_B64_PART2

Run tools/prepare-resume-secrets.ps1 locally on Windows to split the PDF's base64 into two secret-sized chunks. Do not paste the encoded content into chat or commit it.

Personal equal-opportunity answers — you must choose the exact answer yourself:
- EEO_GENDER_RESPONSE
- EEO_ETHNICITY_RESPONSE
- EEO_RACE_RESPONSE
- EEO_VETERAN_RESPONSE
- EEO_DISABILITY_RESPONSE

The allowed options are shown on the RainFocus form. For example, non-disclosure is an available option in some groups, but the agent will not select it unless you explicitly enter that exact option as your own chosen secret.

Safety:
- If any required secret is missing or does not match a visible form option, the agent stops before submission.
- The agent never invents work authorization, sponsorship, legal declarations or other screening answers.
- The agent stops at CAPTCHA or bot checks and does not bypass them.
- The Yoda Indeed page previously returned HTTP 403 to the hosted browser. Its official website showed a general Contact Us form, not a job application. The agent will not send an unsolicited contact message or claim an application was sent.
- The agent checks for an existing RainFocus submission before acting and submits at most once per run.
- The resume is decoded into the runner's temporary directory and deleted after the browser run. It is never committed to the public repository.
