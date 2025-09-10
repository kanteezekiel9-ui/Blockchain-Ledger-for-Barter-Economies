(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-ASSET u101)
(define-constant ERR-INVALID-PARTY u102)
(define-constant ERR-INVALID-AMOUNT u103)
(define-constant ERR-INVALID-DURATION u104)
(define-constant ERR-INVALID-THRESHOLD u105)
(define-constant ERR-PROPOSAL-ALREADY-EXISTS u106)
(define-constant ERR-PROPOSAL-NOT-FOUND u107)
(define-constant ERR-INVALID-TIMESTAMP u108)
(define-constant ERR-ESCROW-NOT-SET u109)
(define-constant ERR-INVALID-MIN-AMOUNT u110)
(define-constant ERR-INVALID-MAX-AMOUNT u111)
(define-constant ERR-PROPOSAL-UPDATE-NOT-ALLOWED u112)
(define-constant ERR-INVALID-UPDATE-PARAM u113)
(define-constant ERR-MAX-PROPOSALS-EXCEEDED u114)
(define-constant ERR-INVALID-PROPOSAL-TYPE u115)
(define-constant ERR-INVALID-FEE-RATE u116)
(define-constant ERR-INVALID-EXPIRY u117)
(define-constant ERR-INVALID-LOCATION u118)
(define-constant ERR-INVALID-TOKEN u119)
(define-constant ERR-INVALID-STATUS u120)

(define-data-var next-proposal-id uint u0)
(define-data-var max-proposals uint u1000)
(define-data-var creation-fee uint u1000)
(define-data-var escrow-contract (optional principal) none)

(define-map proposals
  uint
  {
    description: (string-utf8 200),
    proposer: principal,
    parties: (list 10 principal),
    assets-offered: (list 10 {token: principal, amount: uint}),
    assets-requested: (list 10 {token: principal, amount: uint}),
    duration: uint,
    threshold: uint,
    timestamp: uint,
    proposal-type: (string-utf8 50),
    fee-rate: uint,
    expiry: uint,
    location: (string-utf8 100),
    token-standard: (string-utf8 20),
    status: bool,
    min-amount: uint,
    max-amount: uint
  }
)

(define-map proposals-by-desc
  (string-utf8 200)
  uint)

(define-map proposal-updates
  uint
  {
    update-desc: (string-utf8 200),
    update-duration: uint,
    update-threshold: uint,
    update-timestamp: uint,
    updater: principal
  }
)

(define-read-only (get-proposal (id uint))
  (map-get? proposals id)
)

(define-read-only (get-proposal-updates (id uint))
  (map-get? proposal-updates id)
)

(define-read-only (is-proposal-registered (desc (string-utf8 200)))
  (is-some (map-get? proposals-by-desc desc))
)

(define-private (validate-description (desc (string-utf8 200)))
  (if (and (> (len desc) u0) (<= (len desc) u200))
      (ok true)
      (err ERR-INVALID-UPDATE-PARAM))
)

(define-private (validate-party (party principal))
  (if (not (is-eq party tx-sender))
      (ok true)
      (err ERR-INVALID-PARTY))
)

(define-private (validate-amount (amount uint))
  (if (> amount u0)
      (ok true)
      (err ERR-INVALID-AMOUNT))
)

(define-private (validate-duration (duration uint))
  (if (> duration u0)
      (ok true)
      (err ERR-INVALID-DURATION))
)

(define-private (validate-threshold (threshold uint))
  (if (and (> threshold u0) (<= threshold u100))
      (ok true)
      (err ERR-INVALID-THRESHOLD))
)

(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
      (ok true)
      (err ERR-INVALID-TIMESTAMP))
)

(define-private (validate-proposal-type (type (string-utf8 50)))
  (if (or (is-eq type "barter") (is-eq type "exchange") (is-eq type "multi-party"))
      (ok true)
      (err ERR-INVALID-PROPOSAL-TYPE))
)

(define-private (validate-fee-rate (rate uint))
  (if (<= rate u10)
      (ok true)
      (err ERR-INVALID-FEE-RATE))
)

(define-private (validate-expiry (expiry uint))
  (if (> expiry block-height)
      (ok true)
      (err ERR-INVALID-EXPIRY))
)

(define-private (validate-location (loc (string-utf8 100)))
  (if (and (> (len loc) u0) (<= (len loc) u100))
      (ok true)
      (err ERR-INVALID-LOCATION))
)

(define-private (validate-token (token (string-utf8 20)))
  (if (or (is-eq token "STX") (is-eq token "SIP-10") (is-eq token "NFT"))
      (ok true)
      (err ERR-INVALID-TOKEN))
)

(define-private (validate-min-amount (min uint))
  (if (> min u0)
      (ok true)
      (err ERR-INVALID-MIN-AMOUNT))
)

(define-private (validate-max-amount (max uint))
  (if (> max u0)
      (ok true)
      (err ERR-INVALID-MAX-AMOUNT))
)

(define-private (validate-asset (asset {token: principal, amount: uint}))
  (begin
    (try! (validate-amount (get amount asset)))
    (ok true)
  )
)

(define-private (validate-assets (assets (list 10 {token: principal, amount: uint})))
  (fold (lambda (asset acc) (and acc (is-ok (validate-asset asset)))) assets (ok true))
)

(define-public (set-escrow-contract (contract-principal principal))
  (begin
    (asserts! (is-none (var-get escrow-contract)) (err ERR-ESCROW-NOT-SET))
    (var-set escrow-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-max-proposals (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-MAX-PROPOSALS-EXCEEDED))
    (asserts! (is-some (var-get escrow-contract)) (err ERR-ESCROW-NOT-SET))
    (var-set max-proposals new-max)
    (ok true)
  )
)

(define-public (set-creation-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get escrow-contract)) (err ERR-ESCROW-NOT-SET))
    (var-set creation-fee new-fee)
    (ok true)
  )
)

(define-public (create-proposal
  (desc (string-utf8 200))
  (parties (list 10 principal))
  (offered (list 10 {token: principal, amount: uint}))
  (requested (list 10 {token: principal, amount: uint}))
  (duration uint)
  (threshold uint)
  (proposal-type (string-utf8 50))
  (fee-rate uint)
  (expiry uint)
  (location (string-utf8 100))
  (token-standard (string-utf8 20))
  (min-amount uint)
  (max-amount uint)
)
  (let (
        (next-id (var-get next-proposal-id))
        (current-max (var-get max-proposals))
        (escrow (var-get escrow-contract))
      )
    (asserts! (< next-id current-max) (err ERR-MAX-PROPOSALS-EXCEEDED))
    (try! (validate-description desc))
    (try! (validate-duration duration))
    (try! (validate-threshold threshold))
    (try! (validate-proposal-type proposal-type))
    (try! (validate-fee-rate fee-rate))
    (try! (validate-expiry expiry))
    (try! (validate-location location))
    (try! (validate-token token-standard))
    (try! (validate-min-amount min-amount))
    (try! (validate-max-amount max-amount))
    (try! (as-contract (validate-assets offered)))
    (try! (as-contract (validate-assets requested)))
    (asserts! (is-none (map-get? proposals-by-desc desc)) (err ERR-PROPOSAL-ALREADY-EXISTS))
    (let ((escrow-recipient (unwrap! escrow (err ERR-ESCROW-NOT-SET))))
      (try! (stx-transfer? (var-get creation-fee) tx-sender escrow-recipient))
    )
    (map-set proposals next-id
      {
        description: desc,
        proposer: tx-sender,
        parties: parties,
        assets-offered: offered,
        assets-requested: requested,
        duration: duration,
        threshold: threshold,
        timestamp: block-height,
        proposal-type: proposal-type,
        fee-rate: fee-rate,
        expiry: expiry,
        location: location,
        token-standard: token-standard,
        status: true,
        min-amount: min-amount,
        max-amount: max-amount
      }
    )
    (map-set proposals-by-desc desc next-id)
    (var-set next-proposal-id (+ next-id u1))
    (print { event: "proposal-created", id: next-id })
    (ok next-id)
  )
)

(define-public (update-proposal
  (proposal-id uint)
  (update-desc (string-utf8 200))
  (update-duration uint)
  (update-threshold uint)
)
  (let ((proposal (map-get? proposals proposal-id)))
    (match proposal
      p
        (begin
          (asserts! (is-eq (get proposer p) tx-sender) (err ERR-NOT-AUTHORIZED))
          (try! (validate-description update-desc))
          (try! (validate-duration update-duration))
          (try! (validate-threshold update-threshold))
          (let ((existing (map-get? proposals-by-desc update-desc)))
            (match existing
              existing-id
                (asserts! (is-eq existing-id proposal-id) (err ERR-PROPOSAL-ALREADY-EXISTS))
              (begin true)
            )
          )
          (let ((old-desc (get description p)))
            (if (is-eq old-desc update-desc)
                (ok true)
                (begin
                  (map-delete proposals-by-desc old-desc)
                  (map-set proposals-by-desc update-desc proposal-id)
                  (ok true)
                )
            )
          )
          (map-set proposals proposal-id
            (merge p {
              description: update-desc,
              duration: update-duration,
              threshold: update-threshold,
              timestamp: block-height
            })
          )
          (map-set proposal-updates proposal-id
            {
              update-desc: update-desc,
              update-duration: update-duration,
              update-threshold: update-threshold,
              update-timestamp: block-height,
              updater: tx-sender
            }
          )
          (print { event: "proposal-updated", id: proposal-id })
          (ok true)
        )
      (err ERR-PROPOSAL-NOT-FOUND)
    )
  )
)

(define-public (get-proposal-count)
  (ok (var-get next-proposal-id))
)

(define-public (check-proposal-existence (desc (string-utf8 200)))
  (ok (is-proposal-registered desc))
)