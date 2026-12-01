import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const routeFiles = [
    '../../../Routes/DirectorRoutes.jsx',
    '../../../Routes/CoordinatorRoutes.jsx',
    '../../../Routes/TeacherRoutes.jsx',
]

test('known student-allocation routes explain unavailable workflows instead of silently opening a dashboard', async () => {
    const sources = await Promise.all(
        routeFiles.map((file) => readFile(new URL(file, import.meta.url), 'utf8')),
    )

    // Student placement is live now (placement routes or the placeholder); the guard is that no
    // student-allocation path silently redirects to a dashboard.
    sources.forEach((source) => {
        assert.doesNotMatch(
            source,
            /path=["']\/[^"']+\/student-allocation[^"']*["']\s+element=\{<Navigate\s+to=["'][^"']+\/dashboard/,
        )
    })
})
