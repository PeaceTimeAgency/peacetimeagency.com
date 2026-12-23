                      </td>

                      <td className="p-4">
                        {formatNumber(
                          creator.diamondsL30D
                        )}
                      </td>

                      <td className="p-4">
                        {formatNumber(
                          creator.validLiveDaysL30D
                        )}
                      </td>

                      <td className="p-4">
                        {formatNumber(
                          creator.liveDurationL30D
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {filteredCreators.length === 0 && (
                <p className="p-6 text-center text-white/40">
                  No matching creators.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <button
              type="button"
              disabled
              className="rounded-xl bg-white/10 px-5 py-3 font-bold opacity-50 cursor-not-allowed"
            >
              Confirm roster import
            </button>

            <p className="mt-3 text-xs text-white/50">
              Saving will be enabled after preview testing.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
