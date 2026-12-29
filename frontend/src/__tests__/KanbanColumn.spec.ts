import KanbanColumn from '@/components/KanbanColumn.vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { ticket } from './fakeApi'

const dropOf = (id: number) => ({ dataTransfer: { getData: () => String(id) } })

describe('KanbanColumn', () => {
  it('takes a ticket dropped anywhere in the column, also when it is empty', async () => {
    const column = mount(KanbanColumn, { props: { status: 'RESOLVED', tickets: [], total: 0 } })
    await column.trigger('drop', dropOf(7))
    await column.find('.column-body').trigger('drop', dropOf(8))
    expect(column.emitted('move')).toEqual([
      [7, 'RESOLVED'],
      [8, 'RESOLVED'],
    ])
  })

  it('does nothing when a ticket is dropped back in its own column', async () => {
    const column = mount(KanbanColumn, {
      props: { status: 'OPEN', tickets: [ticket({ id: 1 })], total: 1 },
    })
    await column.trigger('drop', dropOf(1))
    expect(column.emitted('move')).toBeUndefined()
  })
})
